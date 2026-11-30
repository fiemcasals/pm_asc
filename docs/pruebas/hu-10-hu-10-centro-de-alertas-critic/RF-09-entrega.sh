#!/usr/bin/env bash
# HU-10 / RF-09 (REQ-1795876195799) — Las alertas dejan de llevar la foto adentro: la piden por la ruta.
#
#   bash docs/pruebas/hu-10-hu-10-centro-de-alertas-critic/RF-09-entrega.sh
#   bash docs/pruebas/hu-10-hu-10-centro-de-alertas-critic/RF-09-entrega.sh --carga 5   # repite la prueba contra PostgreSQL N veces
#
# Corre las pruebas de los criterios 1, 3, 4 y 6: por HTTP (e2e, sin base) y contra PostgreSQL real (int, con su propio edificio de 5
# máquinas y 5 alertas de 500 KB), y comprueba que la prueba contra la base no deja datos. Los criterios 2 y 5 (la foto en el Portal ECA y
# en el visor del backoffice) son de pantalla: ver RF-09-entrega.md, pasos 1 y 2 con sus capturas, y la prueba de la web
# (src/backoffice/monitoreo.test.ts, «comoMostrarFoto»).
# Requiere `npm run db:up` y DATABASE_URL y DATABASE_APP_PASSWORD en el entorno. No necesita la API levantada ni los datos de demo.

set -u
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
CARGA=0; [ "${1:-}" = "--carga" ] && CARGA="${2:-5}"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1" | tr -d '\r'; }
[ -n "${DATABASE_URL:-}" ] || { echo "  ❌ falta DATABASE_URL (y DATABASE_APP_PASSWORD) en el entorno"; exit 2; }
cd "$RAIZ/apps/api"

restos() { sql "select (select count(*) from consorcios where nombre like 'Int-test H10RF09-int%')||'|'||(select count(*) from usuarios where usuario like 'H10RF09-int%')||'|'||(select count(*) from acuses_recibo_legal where usuario like 'H10RF09-int%' or alerta_id like '%H10RF09-int%')||'|'||(select count(*) from avisos_falla where alerta_id like '%H10RF09-int%')"; }

echo "== HU-10 / RF-09"
echo "1, 3 y 4. Por HTTP, sin base (e2e)"
R="$(npx jest test/alertas-payload-fotos.e2e-spec 2>&1 | grep -E '^Tests:')"
echo "$R" | grep -q "failed" && fail "alertas-payload-fotos.e2e-spec: $R" || pass "alertas-payload-fotos.e2e-spec: $R"

echo "1, 3 y 4. Contra PostgreSQL real (5 alertas de 500 KB, reinicio de la API en el medio)"
for i in 1 2; do
  R="$(npx jest --config jest.int.config.js test/alertas-payload-fotos 2>&1 | grep -E '^Tests:')"
  echo "$R" | grep -q "failed" && fail "corrida $i: $R" || pass "corrida $i: $R"
done
[ "$(restos)" = "0|0|0|0" ] && pass "no dejó edificios, usuarios, acuses ni avisos de prueba (se puede correr de nuevo)" || fail "quedaron datos: $(restos)"

echo "6. Las pruebas existentes de HU-10, HU-11, HU-05 y HU-17 siguen en verde (unitarias y e2e de la API)"
R="$(npx jest 2>&1 | grep -E '^Tests:')"
echo "$R" | grep -q "failed" && fail "API: $R" || pass "API: $R"
R="$(cd "$RAIZ/apps/web" && npx vitest run src/backoffice src/eca 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E '^ +Tests ')"
echo "$R" | grep -q "failed" && fail "web (backoffice y Portal ECA): $R" || pass "web (backoffice y Portal ECA): $(echo "$R" | xargs)"

if [ "$CARGA" -gt 0 ]; then
  echo "== Carga: $CARGA corridas de la prueba contra PostgreSQL"
  MAL=0; MAX=0
  for i in $(seq 1 "$CARGA"); do
    T0=$(date +%s); npx jest --config jest.int.config.js test/alertas-payload-fotos >/dev/null 2>&1 || MAL=$((MAL+1)); T=$(( $(date +%s) - T0 )); [ "$T" -gt "$MAX" ] && MAX=$T
  done
  echo "  corridas: $CARGA · fallidas: $MAL · la más lenta: ${MAX} s"
  { [ "$MAL" = "0" ] && [ "$(restos)" = "0|0|0|0" ]; } && pass "$CARGA corridas, 0 fallidas, sin restos" || fail "$MAL fallidas; restos $(restos)"
fi

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
