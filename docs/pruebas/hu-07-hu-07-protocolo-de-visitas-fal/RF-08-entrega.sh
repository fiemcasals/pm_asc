#!/usr/bin/env bash
# HU-07 / RF-08 (REQ-1796069211848) — Una visita fallida deja las máquinas del edificio en «Advertencia».
#
#   bash docs/pruebas/hu-07-hu-07-protocolo-de-visitas-fal/RF-08-entrega.sh
#   bash docs/pruebas/hu-07-hu-07-protocolo-de-visitas-fal/RF-08-entrega.sh --carga 5   # repite la prueba contra PostgreSQL N veces
#
# Criterios 1 a 4 por HTTP (e2e, sin base); 1 a 3 contra PostgreSQL real (edificio propio, reinicio de la API en el medio, sin dejar datos).
# Si además hay una API levantada en BASE_URL con los datos de demo, corre HU-05 RF-01 (el monitoreo con un equipo en «Advertencia»), que
# antes de esta Tarea fallaba justo en eso. Requiere `npm run db:up` y DATABASE_URL y DATABASE_APP_PASSWORD en el entorno.

set -u
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"; export BASE_URL
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
CARGA=0; [ "${1:-}" = "--carga" ] && CARGA="${2:-5}"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1" | tr -d '\r'; }
[ -n "${DATABASE_URL:-}" ] || { echo "  ❌ falta DATABASE_URL (y DATABASE_APP_PASSWORD) en el entorno"; exit 2; }
restos() { sql "select (select count(*) from consorcios where nombre like 'Int-test H07RF08-int%')||'|'||(select count(*) from usuarios where usuario like 'H07RF08-int%')||'|'||(select count(*) from visitas_fallidas where consorcio_id not in (select id::text from consorcios))"; }
cd "$RAIZ/apps/api"

echo "== HU-07 / RF-08"
echo "Criterios 1 a 4 por HTTP (e2e)"
R="$(npx jest test/visita-fallida-advertencia.e2e-spec 2>&1 | grep -E '^Tests:')"
echo "$R" | grep -q "failed" && fail "visita-fallida-advertencia.e2e-spec: $R" || pass "visita-fallida-advertencia.e2e-spec: $R"

echo "Criterios 1 a 3 contra PostgreSQL real"
for i in 1 2; do
  R="$(npx jest --config jest.int.config.js test/visita-fallida-advertencia 2>&1 | grep -E '^Tests:')"
  echo "$R" | grep -q "failed" && fail "corrida $i: $R" || pass "corrida $i: $R"
done
[ "$(restos)" = "0|0|0" ] && pass "no dejó edificios, usuarios ni visitas fallidas de prueba" || fail "quedaron datos: $(restos)"

echo "Las pruebas existentes de la API siguen en verde"
R="$(npx jest 2>&1 | grep -E '^Tests:')"
echo "$R" | grep -q "failed" && fail "API: $R" || pass "API: $R"

if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/health")" = "200" ]; then
  echo "Integrado: HU-05 RF-01 (monitoreo) contra $BASE_URL"
  R="$(bash "$RAIZ/docs/pruebas/hu-05-hu-05-tablero-dinamico-de-moni/RF-01-entrega.sh" 2>&1 | grep -E '^Resultado')"
  echo "$R" | grep -q ", 0 con error" && pass "HU-05 RF-01: $R" || fail "HU-05 RF-01: $R"
else
  echo "   (sin API en $BASE_URL: no se corrió HU-05 RF-01)"
fi

if [ "$CARGA" -gt 0 ]; then
  echo "== Carga: $CARGA corridas de la prueba contra PostgreSQL"
  MAL=0; MAX=0
  for i in $(seq 1 "$CARGA"); do
    T0=$(date +%s); npx jest --config jest.int.config.js test/visita-fallida-advertencia >/dev/null 2>&1 || MAL=$((MAL+1)); T=$(( $(date +%s) - T0 )); [ "$T" -gt "$MAX" ] && MAX=$T
  done
  echo "  corridas: $CARGA · fallidas: $MAL · la más lenta: ${MAX} s"
  { [ "$MAL" = "0" ] && [ "$(restos)" = "0|0|0" ]; } && pass "$CARGA corridas, 0 fallidas, sin restos" || fail "$MAL fallidas; restos $(restos)"
fi

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
