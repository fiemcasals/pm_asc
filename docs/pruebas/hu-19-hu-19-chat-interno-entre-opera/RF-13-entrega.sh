#!/usr/bin/env bash
# HU-19 / RF-13 (REQ-1795892264438) — La ECA ve el Chat en su Portal: sus conversaciones privadas, sin grupo general.
#
#   bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-13-entrega.sh
#
# Comprueba el cambio en el código (el menú de la ECA tiene «Chat», la pantalla no le da el grupo general, el rótulo «ECA · empresa», el chat en un celular),
# las pruebas de la API (la lista de conversaciones trae la empresa de cada ECA; si la base responde, también las de integración), los tipos y todas las pruebas
# de la web y, si la API y la web compilada responden (API_URL, por defecto http://127.0.0.1:3050/api; WEB_URL, por defecto https://localhost:4173, con los datos
# de demo de HU-04 RF-02), corre RF-13-navegador.cjs: Playwright en un celular de 360 px con una ECA y un Firmante conversando (texto y foto) y una segunda ECA que
# no ve nada de eso. Al terminar no deja datos y deja RF-13-paso-1.png a RF-13-paso-7.png en imagenes/.
# Las pruebas contra PostgreSQL necesitan la base levantada (npm run db:up) y, en el entorno, DATABASE_URL, DATABASE_APP_PASSWORD y AUTH_JWT_SECRET.
set -u
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
API="$REPO_ROOT/apps/api"; WEB="$REPO_ROOT/apps/web"; AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_URL="${API_URL:-http://127.0.0.1:3050/api}"
WEB_URL="${WEB_URL:-https://localhost:4173}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OK=0; KO=0; OMITIDOS=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
omit() { echo "  ⏭️  $1"; OMITIDOS=$((OMITIDOS+1)); }
verde_jest() { grep -qE "^Tests:.* passed" "$1" && ! grep -qE "^Tests:.* failed" "$1"; }
verde_vitest() { grep -qE "Tests .* passed" "$1" && ! grep -qE "Tests .* failed" "$1"; }

echo "== HU-19 / RF-13"
echo "1. El cambio está en el código (Criterios 1 a 4)"
VISTA="$WEB/src/chat/ChatOperativoView.tsx"
grep -q "item.id === 'chat' && rol === 'eca'" "$WEB/src/ui/navegacion.ts" && fail "el menú todavía le quita el «Chat» a la ECA" || pass "el menú de la ECA tiene «Chat» (ya no se le quita en itemsDeNavegacion)"
grep -q "usuario.rol !== 'eca'" "$WEB/src/App.tsx" && fail "la aplicación todavía le quita la pantalla del chat a la ECA" || pass "la aplicación le muestra la pantalla del chat a la ECA"
grep -q "const sinGrupo = usuario.rol === 'eca';" "$VISTA" && grep -q "Elegí una conversación de la lista para empezar." "$VISTA" && pass "la pantalla no le da a la ECA el «Grupo General» ni nada abierto: espera a que elija un contacto" || fail "la pantalla no cierra el grupo a la ECA"
grep -q "export function etiquetaDeContacto" "$WEB/src/chat/etiquetaRol.ts" && grep -q "etiquetaDeContacto(c.rol, c.eca)" "$VISTA" && pass "los contactos ECA se rotulan «ECA · empresa» en la lista, la cabecera y los mensajes" || fail "falta el rótulo «ECA · empresa»"
grep -q "fetchConSesion('/api/consorcios')" "$VISTA" && pass "el selector de edificio se arma con lo que la API le da a quien escribe (para una ECA, solo los de su empresa)" || fail "el selector de edificio cambió de fuente"
grep -q "@media (max-width: 720px)" "$WEB/src/chat/chat.css" && grep -q "ANCHO_MAXIMO_CELULAR_PX = 720" "$WEB/src/chat/movil.ts" && pass "en un celular la lista y la conversación se ven de a una (chat.css y movil.ts, mismo ancho)" || fail "falta el chat para celular"
grep -q "eca: c.eca" "$API/src/chat/chat.service.ts" && pass "la API trae la empresa de cada contacto ECA en la lista de conversaciones" || fail "la API no trae la empresa del contacto ECA"

echo "2. Pruebas de la API: la lista de conversaciones con la empresa, las del chat y todas"
(cd "$API" && NO_COLOR=1 npx jest chat-eca > "$TMP/n.txt" 2>&1)
verde_jest "$TMP/n.txt" && pass "chat-eca.spec y chat-eca.e2e-spec (incluyen la empresa en el canal de la ECA): $(grep -E '^Tests:' "$TMP/n.txt" | tr -s ' ')" || { fail "pruebas de la API de la ECA en el chat"; tail -30 "$TMP/n.txt"; }
(cd "$API" && NO_COLOR=1 npx jest > "$TMP/t.txt" 2>&1)
verde_jest "$TMP/t.txt" && pass "toda la API: $(grep -E '^Tests:' "$TMP/t.txt" | tr -s ' ')" || { fail "pruebas de la API"; grep -E "^FAIL|●.*›" "$TMP/t.txt" | head -10; }
(cd "$API" && npx tsc --noEmit -p tsconfig.json > "$TMP/ta.txt" 2>&1) && pass "la API compila sin errores de tipos" || { fail "errores de tipos en la API"; head "$TMP/ta.txt"; }
if docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js chat- --testTimeout=120000 > "$TMP/i.txt" 2>&1)
  verde_jest "$TMP/i.txt" && pass "todas las de integración del chat con PostgreSQL real siguen en verde: $(grep -E '^Tests:' "$TMP/i.txt" | tr -s ' ')" || { fail "pruebas de integración del chat"; grep -E "^FAIL|●.*›" "$TMP/i.txt" | head -10; }
else
  omit "la base no responde (npm run db:up): sin pruebas de integración"
fi

echo "3. La web: tipos y todas las pruebas"
(cd "$WEB" && npx tsc --noEmit -p . > "$TMP/tw.txt" 2>&1) && pass "la web compila sin errores de tipos" || { fail "errores de tipos"; head "$TMP/tw.txt"; }
(cd "$WEB" && NO_COLOR=1 npx vitest run > "$TMP/w.txt" 2>&1)
verde_vitest "$TMP/w.txt" && pass "toda la web:$(grep -E '^ +Tests ' "$TMP/w.txt" | tr -s ' ')" || { fail "pruebas de la web"; tail -20 "$TMP/w.txt"; }

echo "4. En el navegador (Playwright, Chrome, celular de 360 px): una ECA y un Firmante conversando, y una segunda ECA que no ve nada"
if curl -sk --ssl-no-revoke -o /dev/null --max-time 5 "$WEB_URL" && curl -s -o /dev/null --max-time 5 "$API_URL/health" && docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  if (cd "$REPO_ROOT" && WEB_URL="$WEB_URL" API_URL="$API_URL" node "$AQUI/RF-13-navegador.cjs" > "$TMP/pw.txt" 2>&1); then
    pass "RF-13-navegador.cjs: $(grep -c '^OK' "$TMP/pw.txt") comprobaciones bien (capturas RF-13-paso-1.png a RF-13-paso-7.png en imagenes/)"; sed 's/^OK   /       /' "$TMP/pw.txt"
  else fail "RF-13-navegador.cjs"; cat "$TMP/pw.txt"; fi
else
  omit "la API, la base o la web no responden (npm run db:up && npm run dev, y npm run build -w apps/web && npm run preview -w apps/web, con los datos de demo de HU-04 RF-02): sin navegador"
fi

echo "== Resultado: $OK bien, $KO mal, $OMITIDOS omitidos"
[ "$KO" -eq 0 ]
