#!/usr/bin/env bash
# HU-14 / RF-04 (REQ-1797291745950) — Cerrar la sesión y volver al ingreso cuando la sesión vence con la app abierta.
#
#   bash docs/pruebas/hu-14-hu-14-acceso-por-rol-y-sesion/RF-04-entrega.sh            # una pasada
#   bash docs/pruebas/hu-14-hu-14-acceso-por-rol-y-sesion/RF-04-entrega.sh --carga 50 # además: 50 refrescos con la sesión vencida, por la API
#
# Requiere `npm run db:up` y la API (BASE_URL, por defecto http://127.0.0.1:3050). Si la web compilada responde en WEB_URL (por defecto
# https://localhost:4173), corre RF-04-navegador.cjs con Playwright. Crea usuarios temporales (rf04.*) y los borra, con sus sesiones, al terminar.

set -u
CARGA=0
[ "${1:-}" = "--carga" ] && CARGA="${2:-50}"
BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"
WEB_URL="${WEB_URL:-https://localhost:4173}"
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../../.." && pwd)"
WEB="$RAIZ/apps/web"
TMP="$(mktemp -d)"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1"; }
json() { node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(eval(process.argv[2]))' "$1" "$2"; }
# ingresar <usuario> → guarda la cookie de refresco en $TMP/<usuario>.cookies
ingresar() { printf '{"usuario":"%s","password":"Demo-Clave-2026"}' "$1" > "$TMP/l.json"; curl -s -c "$TMP/$1.cookies" -o "$TMP/lr.json" -X POST -H 'Content-Type: application/json' -d @"$TMP/l.json" "$BASE_URL/api/auth/login"; json "$TMP/lr.json" 'b.accessToken'; }
# refrescar <usuario> → código en $CODE y respuesta en $TMP/rf.json
refrescar() { CODE="$(curl -s -b "$TMP/$1.cookies" -c "$TMP/$1.cookies" -o "$TMP/rf.json" -w '%{http_code}' -X POST "$BASE_URL/api/auth/refresh")"; }
limpiar() { sql "delete from sesiones where usuario_id in (select id from usuarios where usuario like 'rf04.%')" >/dev/null 2>&1; sql "delete from usuarios where usuario like 'rf04.%'" >/dev/null 2>&1; rm -rf "$TMP"; }
trap limpiar EXIT

echo "== HU-14 / RF-04 contra $BASE_URL"
HASH="$(cd "$RAIZ" && node -e 'console.log(require("bcryptjs").hashSync("Demo-Clave-2026",4))')"
sql "delete from usuarios where usuario like 'rf04.%'" >/dev/null
sql "insert into usuarios (usuario, nombre, rol, eca, password_hash) values ('rf04.secretaria','Sesión Prueba','secretaria',null,'$HASH'), ('rf04.admin','Admin Prueba','administrador',null,'$HASH')" >/dev/null
T="$(ingresar rf04.secretaria)"; { [ -n "$T" ] && [ "$T" != "undefined" ]; } || { echo "  ❌ no pude ingresar: ¿está la API en $BASE_URL?"; exit 1; }
ID="$(sql "select id from usuarios where usuario='rf04.secretaria'")"

echo "1. Lo que contesta el servidor (la pantalla muestra ese motivo)"
refrescar rf04.secretaria; [ "$CODE" = "200" ] && pass "con la sesión vigente el refresco da 200" || fail "refresco vigente → $CODE"
sql "update sesiones set expira_en = now() - interval '1 minute' where usuario_id = '$ID'" >/dev/null
refrescar rf04.secretaria; M="$(json "$TMP/rf.json" 'b.message')"
[ "$CODE" = "401" ] && [ "$M" = "La sesión venció. Volvé a ingresar." ] && pass "con la sesión vencida en la base el refresco da 401 «$M»" || fail "refresco vencido → $CODE «$M»"
CODE="$(curl -s -o "$TMP/rf.json" -w '%{http_code}' -X POST "$BASE_URL/api/auth/refresh")"; M="$(json "$TMP/rf.json" 'b.message')"
[ "$CODE" = "401" ] && pass "sin cookie de sesión el refresco da 401 «$M»" || fail "refresco sin cookie → $CODE"

echo "2. Criterios 1 a 5 en la web: las pruebas automáticas"
(cd "$WEB" && NO_COLOR=1 npx vitest run src/auth/sesion.test.ts > "$TMP/v.txt" 2>&1)
R="$(grep -E '^ *Tests ' "$TMP/v.txt" | head -1 | sed 's/^ *//')"
echo "$R" | grep -q passed && ! echo "$R" | grep -q failed && pass "sesion.test.ts: $R (vencida, sin motivo, revocada, sin señal y 503)" || fail "sesion.test.ts: $R"

if [ "$CARGA" -gt 0 ]; then
  echo "3. Carga: $CARGA refrescos con la sesión vencida"
  BIEN=0; LENTA=0
  for i in $(seq 1 "$CARGA"); do
    L="$(curl -s -b "$TMP/rf04.secretaria.cookies" -o /dev/null -w '%{http_code} %{time_total}' -X POST "$BASE_URL/api/auth/refresh")"; set -- $L
    [ "$1" = "401" ] && BIEN=$((BIEN+1)); MS="$(node -e 'console.log(Math.round(Number(process.argv[1])*1000))' "$2")"; [ "$MS" -gt "$LENTA" ] && LENTA="$MS"
  done
  [ "$BIEN" = "$CARGA" ] && pass "$CARGA de $CARGA refrescos vencidos dieron 401 (nunca un 5xx que dejara la sesión colgada); el más lento $LENTA ms" || fail "carga: $BIEN de $CARGA dieron 401"
fi

if curl -sk -o /dev/null --max-time 5 "$WEB_URL"; then
  echo "4. En el navegador (Playwright, Chrome): $WEB_URL"
  if (cd "$RAIZ" && WEB_URL="$WEB_URL" BASE_URL="$BASE_URL" RF04_SECRETARIA=rf04.secretaria RF04_ADMIN=rf04.admin RF04_DB="$DB_CONTAINER" node "$AQUI/RF-04-navegador.cjs" > "$TMP/pw.txt" 2>&1); then
    pass "RF-04-navegador.cjs: $(grep -c '^OK' "$TMP/pw.txt") comprobaciones bien"; sed 's/^/        /' "$TMP/pw.txt"
  else fail "RF-04-navegador.cjs"; sed 's/^/        /' "$TMP/pw.txt"; fi
else
  echo "4. (la web no responde en $WEB_URL: no corro la prueba en el navegador)"
fi

echo
echo "== Resultado: $OK OK, $KO con error"
[ "$KO" -eq 0 ]
