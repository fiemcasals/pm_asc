#!/usr/bin/env bash
# HU-08 / RF-10 (REQ-1795879393954) — Los scripts de entrega y las pruebas de integración usan equipos que existen.
#
#   bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-10-entrega.sh
#   bash docs/pruebas/hu-08-hu-08-panel-de-liquidacion-rap/RF-10-entrega.sh --carga 3     # repite N veces los que terminan en verde
#
# Requiere `npm run db:up`, la API levantada y recién arrancada (BASE_URL, por defecto http://127.0.0.1:3050) con los datos de demo de
# HU-04 (RF-02-datos-demo.sh), y DATABASE_URL y DATABASE_APP_PASSWORD en el entorno (las pruebas de integración y HU-11 RF-11/RF-14 los
# usan). Recorre las 4 condiciones de la Tarea e imprime la tabla de cada script. No deja datos: cada script borra lo suyo, y al final se
# comprueba que no quedó ningún edificio «DP …» ni usuario «dp.…».
# HU-08 RF-05 (dos fases con un reinicio de la API) no se corre acá: ver su cabecera.

set -u
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"; export BASE_URL
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
CARGA=0; [ "${1:-}" = "--carga" ] && CARGA="${2:-3}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1" | tr -d '\r'; }
cd "$RAIZ"

# Los que terminan en verde (con equipo propio) y lo que se espera de los demás (bien / con error, por las causas de su cabecera).
VERDES="hu-06-hu-06-gestion-de-fallas-critic/RF-06 hu-06-hu-06-gestion-de-fallas-critic/RF-02 hu-06-hu-06-gestion-de-fallas-critic/RF-05
  hu-06-hu-06-gestion-de-fallas-critic/RF-07 hu-11-hu-11-notificaciones-automatic/RF-06 hu-11-hu-11-notificaciones-automatic/RF-11
  hu-17-hu-17-inspeccion-tecnica-por-s/RF-03 hu-17-hu-17-inspeccion-tecnica-por-s/RF-08"
CON_MOTIVO="hu-05-hu-05-tablero-dinamico-de-moni/RF-01:20/2 hu-05-hu-05-tablero-dinamico-de-moni/RF-02:11/8 hu-06-hu-06-gestion-de-fallas-critic/RF-01:1/7
  hu-06-hu-06-gestion-de-fallas-critic/RF-03:0/25 hu-06-hu-06-gestion-de-fallas-critic/RF-04:1/9 hu-08-hu-08-panel-de-liquidacion-rap/RF-01:0/9
  hu-08-hu-08-panel-de-liquidacion-rap/RF-03:4/7 hu-08-hu-08-panel-de-liquidacion-rap/RF-04:14/2 hu-10-hu-10-centro-de-alertas-critic/RF-04:1/8
  hu-11-hu-11-notificaciones-automatic/RF-03:3/3 hu-11-hu-11-notificaciones-automatic/RF-05:12/2 hu-11-hu-11-notificaciones-automatic/RF-14:7/6"

correr() { # correr <historia/RF-NN> → "bien/con error" en $R y el código de salida en $RC
  timeout 400 bash "docs/pruebas/$1-entrega.sh" > "$TMP/s.log" 2>&1; RC=$?
  R="$(grep -c '✅' "$TMP/s.log")/$(grep -c '❌' "$TMP/s.log")"
}

echo "== HU-08 / RF-10 contra $BASE_URL"
echo "1. Los scripts que podían terminar con 0 errores lo hacen; los demás, con el motivo escrito"
for s in $VERDES; do correr "$s"; [ "$RC" = "0" ] && pass "$s → $R" || fail "$s → $R (código $RC)"; done
for par in $CON_MOTIVO; do
  s="${par%%:*}"; esperado="${par#*:}"; correr "$s"
  if [ "$R" = "$esperado" ] && grep -q "HU-08 RF-10" "docs/pruebas/$s-entrega.sh"; then pass "$s → $R, con el motivo en su cabecera"; else fail "$s → $R (se esperaba $esperado)"; fi
done

echo "2. Usan un equipo que existe y no dejan datos"
[ "$(sql "select count(*) from consorcios where nombre like 'DP %'")|$(sql "select count(*) from usuarios where usuario like 'dp.%' or usuario='demo.rt'")" = "0|0" ] \
  && pass "no quedó ningún edificio «DP …» ni usuario temporal" || fail "quedaron datos: $(sql "select count(*) from consorcios where nombre like 'DP %'") edificios"
if [ -n "${DATABASE_URL:-}" ]; then
  R="$(cd apps/api && npx jest --config jest.int.config.js test/avisos-persistencia test/fallas-persistencia 2>&1 | grep -E '^Tests:')"
  echo "$R" | grep -q "failed" && fail "pruebas de integración: $R" || pass "avisos-persistencia y fallas-persistencia contra PostgreSQL: $R"
else
  echo "   (sin DATABASE_URL: no se corrieron las pruebas de integración)"
fi

echo "3. No se quitó ninguna comprobación"
FUERA=0
for f in $(git diff --name-only origin/dev -- 'docs/pruebas/**/RF-*-entrega.sh'); do
  a="$(git show "origin/dev:$f" | grep -cE '(^|[^a-z])(pass|fail) ')"; d="$(grep -cE '(^|[^a-z])(pass|fail) ' "$f")"
  [ "$d" -ge "$a" ] || { FUERA=1; echo "     $f: $a → $d"; }
done
[ "$FUERA" = "0" ] && pass "ningún script tiene menos comprobaciones (pass/fail) que en dev" || fail "hay scripts con menos comprobaciones"

echo "4. Ningún script nombra las máquinas retiradas"
N="$(git grep -l -E 'MAQ-(CORRIENTES|SANTAFE|CALLAO)' -- 'docs/pruebas/**/*.sh' 'docs/pruebas/**/*.cjs' 'docs/pruebas/**/*.mjs' 'docs/pruebas/**/*.js' | wc -l)"
[ "$N" = "0" ] && pass "git grep de los tres nombres en docs/pruebas no devuelve scripts" || fail "$N scripts todavía los nombran"
[ -f docs/decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/README.md ] && pass "la tabla antes/después está en docs/decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/" || fail "falta la tabla"

if [ "$CARGA" -gt 0 ]; then
  echo "== Carga: $CARGA corridas de cada script en verde"
  MAL=0; MAX=0
  for i in $(seq 1 "$CARGA"); do
    for s in $VERDES; do
      [ "$s" = "hu-06-hu-06-gestion-de-fallas-critic/RF-06" ] && continue   # pide la API recién arrancada
      T0=$(date +%s); correr "$s"; T=$(( $(date +%s) - T0 )); [ "$T" -gt "$MAX" ] && MAX=$T
      [ "$RC" = "0" ] || { MAL=$((MAL+1)); echo "     falló $s en la corrida $i"; }
    done
  done
  echo "  corridas: $((CARGA * 7)) · fallidas: $MAL · la más lenta: ${MAX} s"
  [ "$MAL" = "0" ] && pass "repetibles: $((CARGA * 7)) corridas, 0 fallidas" || fail "$MAL corridas fallidas"
fi

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
