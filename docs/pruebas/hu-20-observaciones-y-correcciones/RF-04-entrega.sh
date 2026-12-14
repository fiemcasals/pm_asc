#!/usr/bin/env bash
# HU-20 RF-04: el menú del Firmante y de la ECA sin secciones que den 403, y el cartel de falla crítica sin tapar el alta ni las pestañas.
#
# Con `npm run db:up` y `npm run dev` andando y los datos de demo (demo.admin y demo.secretaria):
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-04-entrega.sh
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-04-entrega.sh --carga 20
#
# Crea sus cuentas (dp.h20rf04.*), un edificio «DP H20RF04 …» y dos informes con falla crítica. Al terminar los marca como solucionados
# (HU-20 RF-07: así salen del aviso sin reiniciar la API) y borra lo que creó.
# Variables: WEB_URL (https://localhost:8050), BASE_URL (http://127.0.0.1:3050), PW_CHANNEL o CHROMIUM_PATH (navegador), CAPTURAS=1.
set -euo pipefail

CARGA=0
if [ "${1:-}" = "--carga" ]; then CARGA="${2:?Falta la cantidad: --carga N}"; fi
[[ "$CARGA" =~ ^[0-9]+$ ]] || { echo "--carga espera un número"; exit 2; }

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
set +u
. "$AQUI/../_comun/datos-propios.sh"
INFORMES=()
limpiar() {
  if [ "${#INFORMES[@]}" -gt 0 ]; then
    local token; token="$(dp_login dp.h20rf04.secretaria)"
    for id in "${INFORMES[@]}"; do dp_api "$token" POST "/api/fallas-criticas/informes/$id/solucionar"; done
  fi
  dp_limpiar
}
trap limpiar EXIT

falla() { echo "  ❌ $1" >&2; exit 1; }

echo "1) Cuentas y edificio propios"
dp_iniciar H20RF04
dp_usuario dp.h20rf04.rt rt_calle
dp_usuario dp.h20rf04.firmante firmante
dp_usuario dp.h20rf04.eca eca "ECA DP H20RF04"
dp_usuario dp.h20rf04.secretaria secretaria
dp_edificio E1 "DP H20RF04 Corrientes 2004" "Av. Corrientes 2004, CABA" dp.h20rf04.rt dp.h20rf04.firmante "ECA DP H20RF04" M1 M2

echo "2) El RT informa una falla crítica en cada ascensor"
TOKEN_RT="$(dp_login dp.h20rf04.rt)"
for maquina in "$E1_M1" "$E1_M2"; do
  dp_api "$TOKEN_RT" POST /api/fallas-criticas/informes "{\"maquinaId\":\"$maquina\",\"inspector\":\"Prueba RF04\",\"cablesDesgastados\":true,\"limitadorAnulado\":true}"
  [ "$DP_CODE" = "201" ] || falla "no pude registrar la falla: $DP_CODE $(head -c 300 "$DP_TMP/r.json")"
  INFORMES+=("$(dp_json "$DP_TMP/r.json" 'b.informe.id')")
done

echo "3) Lo que la API le niega a cada rol (las secciones que se ocultan)"
TOKEN_FIRMANTE="$(dp_login dp.h20rf04.firmante)"
TOKEN_ECA="$(dp_login dp.h20rf04.eca)"
codigo() {
  dp_api "$1" GET "$3"
  [ "$DP_CODE" = "$2" ] || falla "$4: se esperaba $2 y respondió $DP_CODE"
  echo "   OK   $4 → $DP_CODE"
}
codigo "$TOKEN_FIRMANTE" 403 /api/eca/maquinas "Firmante en Portal ECA"
codigo "$TOKEN_FIRMANTE" 403 /api/semaforo "Firmante en Secretaría (Semáforo)"
codigo "$TOKEN_ECA" 403 /api/firmante/maquinas "ECA en Portal Firmante"
codigo "$TOKEN_ECA" 403 /api/semaforo "ECA en Secretaría (Semáforo)"
codigo "$TOKEN_FIRMANTE" 200 /api/firmante/maquinas "Firmante en su portal"
codigo "$TOKEN_ECA" 200 /api/eca/maquinas "ECA en su portal"

echo "4) La app en el navegador"
set +e
FIRMANTE=dp.h20rf04.firmante ECA=dp.h20rf04.eca SECRETARIA=dp.h20rf04.secretaria CLAVE="$DP_CLAVE" REPETICIONES="$CARGA" \
  node "$AQUI/RF-04-navegador.cjs"
RESULTADO=$?
set -e
[ "$RESULTADO" = "0" ] || falla "la prueba del navegador falló"
echo "HU-20 RF-04: todas las verificaciones pasaron."
