#!/usr/bin/env bash
# HU-08 / RF-11 (REQ-1796068672996) — Las 6 pruebas de integración que usaban máquinas y alertas de ejemplo prueban con un edificio propio.
#
#   bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-11-entrega.sh
#   bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-11-entrega.sh --carga 3   # repite las 6 suites N veces más
#
# Requiere `npm run db:up` y DATABASE_URL y DATABASE_APP_PASSWORD en el entorno. No necesita la API levantada ni los datos de demo.

set -u
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
CARGA=0; [ "${1:-}" = "--carga" ] && CARGA="${2:-3}"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1" | tr -d '\r'; }
[ -n "${DATABASE_URL:-}" ] || { echo "  ❌ falta DATABASE_URL (y DATABASE_APP_PASSWORD) en el entorno"; exit 2; }
SUITES="test/acuse-persistencia test/acuse-unico test/alertas-avisos test/backoffice test/firmante-persistencia test/portal-eca-sesion"
restos() { sql "select (select count(*) from consorcios where nombre like 'Int-test %')||'|'||(select count(*) from usuarios where usuario ~ '^(RF03-int|RF05-int|RF04e-int|RF01bo-int|HU15e-int)')||'|'||(select count(*) from acuses_recibo_legal where alerta_id ~ 'RF03-int|RF05-int|RF04e-int|HU15e-int')||'|'||(select count(*) from reportes_parada where maquina_id not in (select 'MAQ-'||c.id||'-'||m.id from consorcios c join maquinas m on m.consorcio_id=c.id))"; }
cd "$RAIZ/apps/api"

echo "== HU-08 / RF-11"
echo "1. Con la base sin datos de demo, las 6 suites pasan (y npm run test:int completo)"
R="$(npx jest --config jest.int.config.js $SUITES 2>&1 | grep -E '^Tests:')"; echo "$R" | grep -q "failed" && fail "las 6 suites: $R" || pass "las 6 suites: $R"
R="$(npx jest --config jest.int.config.js 2>&1 | grep -E '^Tests:')"; echo "$R" | grep -q "failed" && fail "npm run test:int: $R" || pass "npm run test:int completo: $R"

echo "2. Se pueden correr dos veces seguidas y no dejan datos"
R="$(npx jest --config jest.int.config.js $SUITES 2>&1 | grep -E '^Tests:')"; echo "$R" | grep -q "failed" && fail "segunda corrida: $R" || pass "segunda corrida: $R"
[ "$(restos)" = "0|0|0|0" ] && pass "sin edificios, usuarios, acuses ni paradas de prueba" || fail "quedaron datos: $(restos)"

echo "3. No nombran máquinas ni alertas de ejemplo ni usuarios sin prefijo"
N="$(grep -l -E "MAQ-(CORRIENTES|SANTAFE|CALLAO)|'gonza'|'ALT-(CP|MAICON)-00[12]'" $(for s in $SUITES; do echo "$s.int-spec.ts"; done) | wc -l)"
[ "$N" = "0" ] && pass "ninguna de las 6 suites los nombra" || fail "$N suites todavía los nombran"

if [ "$CARGA" -gt 0 ]; then
  echo "== Carga: $CARGA corridas más de las 6 suites"
  MAL=0; for i in $(seq 1 "$CARGA"); do npx jest --config jest.int.config.js $SUITES >/dev/null 2>&1 || MAL=$((MAL+1)); done
  echo "  corridas: $CARGA · fallidas: $MAL · restos: $(restos)"
  { [ "$MAL" = "0" ] && [ "$(restos)" = "0|0|0|0" ]; } && pass "$CARGA corridas, 0 fallidas, sin restos" || fail "$MAL fallidas"
fi

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
