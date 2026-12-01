#!/usr/bin/env bash
# HU-09 / RF-03 (REQ-1796084995247) — El Portal ECA y la vista de firma usan el mes actual en hora de Buenos Aires.
#
#   bash docs/pruebas/hu-09-hu-09-portal-de-monitoreo-de-c/RF-03-entrega.sh
#   bash docs/pruebas/hu-09-hu-09-portal-de-monitoreo-de-c/RF-03-entrega.sh --carga 3   # repite las pruebas de borde de mes N veces
#
# No necesita la base ni la API levantada: corre pruebas de la API (Jest).
#   1 y 2. test/mes-buenos-aires.e2e-spec.ts: mueve el reloj a 30/11/2026 22:00 y 23:00 y a 01/12/2026 00:30 (Buenos Aires).
#   3.     Busca el mes 2026-11 escrito fijo en apps/api/src (sólo puede estar en el semillero de máquinas de ejemplo).
#   4.     La suite completa con la fecha por defecto (25/11/2026 12:00) y con RELOJ_FIJO en 30/11/2026 23:00.

set -u
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
CARGA=0; [ "${1:-}" = "--carga" ] && CARGA="${2:-3}"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
cd "$RAIZ/apps/api"
tests() { npx jest "$@" 2>&1 | grep -E '^Tests:'; }

echo "== HU-09 / RF-03"
echo "1 y 2. El borde del mes (30/11 → 01/12, hora de Buenos Aires)"
R="$(tests test/mes-buenos-aires)"; echo "$R" | grep -q "failed" && fail "mes-buenos-aires: $R" || pass "mes-buenos-aires: $R"

echo "3. Sin el mes 2026-11 escrito fijo fuera del semillero de ejemplo"
FUERA="$(grep -rn "'2026-11'" src --include=*.ts | grep -v "src/firmante/firmante.service.ts" | wc -l)"
EN_SEMILLERO="$(awk '/resetSeed\(\): void \{/,/getMaquinas\(\): MaquinaAsignada/' src/firmante/firmante.service.ts | grep -c "'2026-11'")"
TOTAL_FIRMANTE="$(grep -c "'2026-11'" src/firmante/firmante.service.ts)"
{ [ "$FUERA" = "0" ] && [ "$EN_SEMILLERO" = "$TOTAL_FIRMANTE" ]; } && pass "sólo en el semillero de ejemplo ($EN_SEMILLERO máquinas)" || fail "fuera del semillero: $FUERA; en firmante.service fuera de resetSeed: $((TOTAL_FIRMANTE - EN_SEMILLERO))"

echo "4. La suite completa no depende del día"
R="$(tests)"; echo "$R" | grep -q "failed" && fail "fecha por defecto (25/11 12:00): $R" || pass "fecha por defecto (25/11 12:00): $R"
R="$(RELOJ_FIJO=2026-12-01T02:00:00Z tests)"; echo "$R" | grep -q "failed" && fail "RELOJ_FIJO 30/11 23:00: $R" || pass "RELOJ_FIJO 30/11 23:00: $R"

if [ "$CARGA" -gt 0 ]; then
  echo "== Carga: $CARGA corridas de las pruebas de borde de mes"
  MAL=0; for i in $(seq 1 "$CARGA"); do tests test/mes-buenos-aires | grep -q "failed" && MAL=$((MAL+1)); done
  echo "  corridas: $CARGA · fallidas: $MAL"
  [ "$MAL" = "0" ] && pass "$CARGA corridas, 0 fallidas" || fail "$MAL corridas fallidas"
fi

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
