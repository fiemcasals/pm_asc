#!/usr/bin/env bash
# HU-20 RF-09: las fechas del informe de falla crítica, en 24 horas y hora de Buenos Aires (iguales a las de la tarjeta del aviso).
#
# Con `npm run db:up` y `npm run dev` andando y los datos de demo (demo.admin y demo.secretaria):
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-09-entrega.sh
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-09-entrega.sh --carga 200
#
# Crea sus cuentas (dp.h20rf09.*), un edificio «DP H20RF09 …» y sus informes de falla. Al terminar marca sus fallas como solucionadas
# (así salen de los paneles sin reiniciar la API) y borra lo que creó. Las fallas que ya estaban en la base quedan sin solucionar.
# Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), PW_CHANNEL o CHROMIUM_PATH (navegador), CAPTURAS=1.
set -euo pipefail

CARGA=0
if [ "${1:-}" = "--carga" ]; then CARGA="${2:?Falta la cantidad: --carga N}"; fi
[[ "$CARGA" =~ ^[0-9]+$ ]] || { echo "--carga espera un número"; exit 2; }

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
set +u
. "$AQUI/../_comun/datos-propios.sh"

falla() { echo "  ❌ $1" >&2; exit 1; }

# Las fallas del edificio de prueba que sigan sin solucionar se cierran antes de borrar todo.
limpiar() {
  if [ -n "${E1_M1:-}" ]; then
    local token; token="$(dp_login dp.h20rf09.secretaria)"
    if [ -n "$token" ]; then
      dp_api "$token" GET /api/fallas-criticas/informes
      for id in $(node -e 'for (const a of JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))) if (a.consorcio.startsWith("DP H20RF09")) console.log(a.informeId)' "$DP_TMP/r.json" | tr -d '\r'); do
        dp_api "$token" POST "/api/fallas-criticas/informes/$id/solucionar"
      done
    fi
  fi
  dp_limpiar
}
trap limpiar EXIT

echo "1) Cuentas y edificio propios"
dp_iniciar H20RF09
dp_usuario dp.h20rf09.rt rt_calle
dp_usuario dp.h20rf09.firmante firmante
dp_usuario dp.h20rf09.secretaria secretaria
dp_edificio E1 "DP H20RF09 Rivadavia 2009" "Av. Rivadavia 2009, CABA" dp.h20rf09.rt dp.h20rf09.firmante "ECA DP H20RF09" M1

echo "2) La app en el navegador (la tarjeta del aviso y el informe, lado a lado)"
set +e
RT=dp.h20rf09.rt SECRETARIA=dp.h20rf09.secretaria CLAVE="$DP_CLAVE" MAQ1="$E1_M1" BASE_URL="$DP_BASE_URL" node "$AQUI/RF-09-navegador.cjs"
RESULTADO=$?
set -e
[ "$RESULTADO" = "0" ] || falla "la prueba del navegador falló"

if [ "$CARGA" -gt 0 ]; then
  echo "3) Carga: $CARGA veces informar → abrir el informe → solucionar"
  TOKEN_RT="$(dp_login dp.h20rf09.rt)"
  TOKEN_S="$(dp_login dp.h20rf09.secretaria)"
  errores=0
  : > "$DP_TMP/tiempos"
  for ((i = 0; i < CARGA; i++)); do
    dp_api "$TOKEN_RT" POST /api/fallas-criticas/informes "{\"maquinaId\":\"$E1_M1\",\"inspector\":\"carga\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}"
    [ "$DP_CODE" = "201" ] || { errores=$((errores + 1)); continue; }
    id="$(dp_json "$DP_TMP/r.json" 'b.informe.id')"
    r="$(curl -s --max-time 30 -o "$DP_TMP/informe.html" -w '%{http_code} %{time_total}' "$DP_BASE_URL/api/fallas-criticas/informes/$id")"
    # El informe tiene que traer «Registrado» como día/mes/año hora:minutos y ninguna fecha en formato técnico.
    if [ "${r%% *}" != "200" ] \
      || ! grep -Eq '<dt>Registrado</dt><dd>[0-9]{2}/[0-9]{2}/[0-9]{4} [0-9]{2}:[0-9]{2}</dd>' "$DP_TMP/informe.html" \
      || grep -Eq '[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:' "$DP_TMP/informe.html"; then
      errores=$((errores + 1))
    fi
    echo "informe ${r##* }" >> "$DP_TMP/tiempos"
    dp_api "$TOKEN_S" POST "/api/fallas-criticas/informes/$id/solucionar"
    [ "$DP_CODE" = "200" ] || errores=$((errores + 1))
  done
  node -e '
    const t = require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").map((l) => Number(l.split(" ")[1]) * 1000).sort((a, b) => a - b);
    console.log(`   informe: ${t.length} pedidos, p95 ${t[Math.floor(t.length * 0.95)].toFixed(1)} ms, máximo ${t[t.length - 1].toFixed(1)} ms`);' "$DP_TMP/tiempos"
  echo "   errores: $errores"
  [ "$errores" = "0" ] || falla "hubo errores en la carga"
fi
echo "HU-20 RF-09: todas las verificaciones pasaron."
