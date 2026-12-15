#!/usr/bin/env bash
# HU-20 RF-11: en el celular el campo para escribir del Chat queda visible por encima de la barra inferior sin desplazar.
#
# Con `npm run db:up` y `npm run dev` andando y los datos de demo (demo.admin y demo.secretaria):
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-11-entrega.sh
#   CAPTURAS=1 bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-11-entrega.sh
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
set +u
. "$AQUI/../_comun/datos-propios.sh"

limpiar() {
  if [ -n "${E1_M1:-}" ]; then
    local token; token="$(dp_login dp.h20rf11.secretaria)"
    if [ -n "$token" ]; then
      dp_api "$token" GET /api/fallas-criticas/informes
      for id in $(node -e 'for (const a of JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))) if (a.consorcio.startsWith("DP H20RF11")) console.log(a.informeId)' "$DP_TMP/r.json" | tr -d '\r'); do
        dp_api "$token" POST "/api/fallas-criticas/informes/$id/solucionar"
      done
    fi
  fi
  dp_limpiar
}
trap limpiar EXIT

echo "1) Cuentas y edificio propios"
dp_iniciar H20RF11
dp_usuario dp.h20rf11.rt rt_calle
dp_usuario dp.h20rf11.firmante firmante
dp_usuario dp.h20rf11.eca eca "ECA DP H20RF11"
dp_usuario dp.h20rf11.secretaria secretaria
dp_usuario dp.h20rf11.admin administrador
dp_edificio E1 "DP H20RF11 Corrientes 2011" "Av. Corrientes 2011, CABA" dp.h20rf11.rt dp.h20rf11.firmante "ECA DP H20RF11" M1

echo "2) Verificación en navegador (Playwright)"
RT=dp.h20rf11.rt \
FIRMANTE=dp.h20rf11.firmante \
ECA=dp.h20rf11.eca \
SECRETARIA=dp.h20rf11.secretaria \
ADMIN=dp.h20rf11.admin \
CLAVE="$DP_CLAVE" \
MAQ1="$E1_M1" \
WEB_URL="${WEB_URL:-https://localhost:8050}" \
BASE_URL="${BASE_URL:-http://127.0.0.1:3050}" \
node "$AQUI/RF-11-navegador.cjs"
