#!/usr/bin/env bash
# HU-20 RF-10: en «Avisos a la ECA» se señalan las fallas ya solucionadas y se puede cerrar su aviso sin enviarlo.
#
# Con `npm run db:up` y `npm run dev` andando y los datos de demo (demo.admin y demo.secretaria):
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-10-entrega.sh
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-10-entrega.sh --carga 200
#
# Crea sus cuentas (dp.h20rf10.*), un edificio «DP H20RF10 …» y sus informes de falla, y corre RF-10-navegador.cjs. Al terminar marca sus fallas
# como solucionadas y cierra sin enviar sus avisos (así no quedan pendientes en la bandeja), y borra lo que creó de la base. Los avisos ya cargados
# en la memoria de la API siguen en la bandeja, cerrados, hasta que se reinicie. Lo que ya estaba en la base no se toca.
# Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), PW_CHANNEL o CHROMIUM_PATH (navegador), CAPTURAS=1.
set -euo pipefail

CARGA=0
if [ "${1:-}" = "--carga" ]; then CARGA="${2:?Falta la cantidad: --carga N}"; fi
[[ "$CARGA" =~ ^[0-9]+$ ]] || { echo "--carga espera un número"; exit 2; }

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
set +u
. "$AQUI/../_comun/datos-propios.sh"

falla() { echo "  ❌ $1" >&2; exit 1; }

# Las fallas del edificio de prueba que sigan sin solucionar se solucionan, y sus avisos abiertos se cierran sin enviar, antes de borrar todo.
limpiar() {
  if [ -n "${E1_M1:-}" ]; then
    local token; token="$(dp_login dp.h20rf10.secretaria)"
    if [ -n "$token" ]; then
      dp_api "$token" GET /api/fallas-criticas/informes
      for id in $(node -e 'for (const a of JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))) if (a.consorcio.startsWith("DP H20RF10")) console.log(a.informeId)' "$DP_TMP/r.json" | tr -d '\r'); do
        dp_api "$token" POST "/api/fallas-criticas/informes/$id/solucionar"
      done
      dp_api "$token" GET /api/avisos
      for id in $(node -e 'for (const a of JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))) if (a.consorcio.startsWith("DP H20RF10") && ["Pendiente de revisión","Falló el envío"].includes(a.estado)) console.log(a.id)' "$DP_TMP/r.json" | tr -d '\r'); do
        dp_api "$token" POST "/api/avisos/$id/cerrar"
      done
    fi
  fi
  dp_limpiar
}
trap limpiar EXIT

echo "1) Cuentas y edificio propios"
dp_iniciar H20RF10
dp_usuario dp.h20rf10.rt rt_calle
dp_usuario dp.h20rf10.firmante firmante
dp_usuario dp.h20rf10.eca eca "ECA DP H20RF10"
dp_usuario dp.h20rf10.secretaria secretaria
dp_usuario dp.h20rf10.admin administrador
dp_edificio E1 "DP H20RF10 Rivadavia 2010" "Av. Rivadavia 2010, CABA" dp.h20rf10.rt dp.h20rf10.firmante "ECA DP H20RF10" M1 M2

echo "2) La app en el navegador"
set +e
RT=dp.h20rf10.rt FIRMANTE=dp.h20rf10.firmante ECA=dp.h20rf10.eca SECRETARIA=dp.h20rf10.secretaria ADMIN=dp.h20rf10.admin \
  CLAVE="$DP_CLAVE" MAQ1="$E1_M1" MAQ2="$E1_M2" BASE_URL="$DP_BASE_URL" node "$AQUI/RF-10-navegador.cjs"
RESULTADO=$?
set -e
[ "$RESULTADO" = "0" ] || falla "la prueba del navegador falló"

if [ "$CARGA" -gt 0 ]; then
  echo "3) Carga: $CARGA veces informar → solucionar → abrir la bandeja → cerrar sin enviar"
  TOKEN_RT="$(dp_login dp.h20rf10.rt)"
  TOKEN_S="$(dp_login dp.h20rf10.secretaria)"
  errores=0
  : > "$DP_TMP/tiempos"
  for ((i = 0; i < CARGA; i++)); do
    dp_api "$TOKEN_RT" POST /api/fallas-criticas/informes "{\"maquinaId\":\"$E1_M1\",\"inspector\":\"carga\",\"cablesDesgastados\":true,\"limitadorAnulado\":false}"
    [ "$DP_CODE" = "201" ] || { errores=$((errores + 1)); continue; }
    id="$(dp_json "$DP_TMP/r.json" 'b.informe.id')"
    r="$(curl -s --max-time 30 -o /dev/null -w '%{http_code} %{time_total}' -X POST -H "Authorization: Bearer $TOKEN_S" "$DP_BASE_URL/api/fallas-criticas/informes/$id/solucionar")"
    [ "${r%% *}" = "200" ] || errores=$((errores + 1))
    r="$(curl -s --max-time 30 -o "$DP_TMP/avisos.json" -w '%{http_code} %{time_total}' -H "Authorization: Bearer $TOKEN_S" "$DP_BASE_URL/api/avisos")"
    [ "${r%% *}" = "200" ] || errores=$((errores + 1))
    echo "bandeja ${r##* }" >> "$DP_TMP/tiempos"
    aviso="$(node -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); const a=l.find((x)=>x.alertaId===process.argv[2]); console.log(a && a.solucionadaPor ? a.id : "")' "$DP_TMP/avisos.json" "$id" | tr -d '\r')"
    [ -n "$aviso" ] || { errores=$((errores + 1)); continue; }
    r="$(curl -s --max-time 30 -o /dev/null -w '%{http_code} %{time_total}' -X POST -H "Authorization: Bearer $TOKEN_S" "$DP_BASE_URL/api/avisos/$aviso/cerrar")"
    [ "${r%% *}" = "201" ] || errores=$((errores + 1))
    echo "cerrar ${r##* }" >> "$DP_TMP/tiempos"
  done
  node -e '
    const filas = require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").map((l) => l.split(" "));
    for (const accion of ["bandeja", "cerrar"]) {
      const t = filas.filter((f) => f[0] === accion).map((f) => Number(f[1]) * 1000).sort((a, b) => a - b);
      console.log(`   ${accion}: ${t.length} pedidos, p95 ${t[Math.floor(t.length * 0.95)].toFixed(1)} ms, máximo ${t[t.length - 1].toFixed(1)} ms`);
    }' "$DP_TMP/tiempos"
  echo "   errores: $errores"
  [ "$errores" = "0" ] || falla "hubo errores en la carga"
fi
echo "HU-20 RF-10: todas las verificaciones pasaron."
