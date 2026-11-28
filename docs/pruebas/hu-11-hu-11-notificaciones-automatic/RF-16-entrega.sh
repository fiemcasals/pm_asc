#!/usr/bin/env bash
# HU-11 / RF-16 (REQ-1795872286993) — Los avisos aprobados por la Secretaría llegan al Firmante por el chat interno.
#
#   bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-entrega.sh
#   bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-16-entrega.sh --carga 30     # además, aprueba 30 avisos seguidos y los cuenta en el chat
#
# Comprueba el cambio en el código (el aviso sale por el chat y ya no por WhatsApp), las pruebas de la API (las de avisos que se adaptaron y las
# nuevas: unitarias, por HTTP con roles reales y contra PostgreSQL real, si la base responde), los tipos y las pruebas de la web y, si la web
# compilada y la API responden (WEB_URL, por defecto https://localhost:4173, con los datos de demo de HU-04 RF-02), corre RF-16-navegador.cjs: la
# Secretaría aprueba un aviso en la bandeja y el Firmante lo lee en su chat, con la etiqueta del edificio y el enlace. Al terminar no deja datos.
set -u
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
API="$REPO_ROOT/apps/api"; WEB="$REPO_ROOT/apps/web"; AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_URL="${WEB_URL:-https://localhost:4173}"
API_URL="${API_URL:-http://127.0.0.1:3050/api}"
CARGA=0
while [ $# -gt 0 ]; do case "$1" in --carga) CARGA="${2:-0}"; shift 2;; *) echo "Argumento desconocido: $1"; exit 2;; esac; done
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OK=0; KO=0; OMITIDOS=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
omit() { echo "  ⏭️  $1"; OMITIDOS=$((OMITIDOS+1)); }
verde_jest() { grep -qE "^Tests:.* passed" "$1" && ! grep -qE "^Tests:.* failed" "$1"; }
verde_vitest() { grep -qE "Tests .* passed" "$1" && ! grep -qE "Tests .* failed" "$1"; }

echo "== HU-11 / RF-16"
echo "1. El cambio está en el código: el aviso sale por el chat y ya no por WhatsApp (Criterios 1 y 3)"
SERVICIO="$API/src/avisos/avisos.service.ts"
grep -q "'chat_firmante'" "$API/src/avisos/avisos.types.ts" && pass "hay un canal nuevo de envío, chat_firmante, y los de WhatsApp quedan sólo para leer los envíos viejos" || fail "falta el canal chat_firmante en avisos.types.ts"
grep -q "this.chat!.enviarMensaje(" "$SERVICIO" && grep -q "tipoSala: 'directo'" "$SERVICIO" && pass "AvisosService manda el aviso con ChatService.enviarMensaje, como mensaje privado (tipoSala: 'directo')" || fail "AvisosService no manda el aviso por el chat"
if grep -q "enviarMensajeAlerta" "$SERVICIO"; then fail "AvisosService todavía llama al conector de WhatsApp para enviar"; else pass "AvisosService ya no llama a enviarMensajeAlerta: aprobar no manda ningún WhatsApp"; fi
grep -q "id: usuario.id, rol: usuario.rol" "$API/src/avisos/avisos.controller.ts" && pass "el controlador le pasa a quien aprueba (id y rol): el mensaje sale a su nombre" || fail "el controlador no pasa el usuario que aprueba"
grep -q "chat_firmante: 'Chat al Firmante'" "$WEB/src/avisos/avisos.ts" && pass "la bandeja de la web nombra el canal nuevo («Chat al Firmante»)" || fail "la web no nombra el canal chat_firmante"

echo "2. Pruebas de la API de avisos: las que se adaptaron al canal nuevo y las nuevas (Criterios 1 a 6)"
(cd "$API" && NO_COLOR=1 npx jest avisos-chat > "$TMP/n.txt" 2>&1)
verde_jest "$TMP/n.txt" && pass "avisos-chat.spec (unitaria) y avisos-chat.e2e-spec (por HTTP con roles reales), nuevas: $(grep -E '^Tests:' "$TMP/n.txt" | tr -s ' ')" || { fail "pruebas nuevas de avisos por el chat"; tail -30 "$TMP/n.txt"; }
(cd "$API" && NO_COLOR=1 npx jest avisos aviso-fallo informe-aviso pdf-legal-email whatsapp-proveedor fallas-persistencia > "$TMP/a.txt" 2>&1)
verde_jest "$TMP/a.txt" && pass "todas las de avisos, enlace, correo con PDF, RF-14 y WhatsApp: $(grep -E '^Tests:' "$TMP/a.txt" | tr -s ' ')" || { fail "pruebas de avisos"; tail -30 "$TMP/a.txt"; }
(cd "$API" && NO_COLOR=1 npx jest > "$TMP/t.txt" 2>&1)
verde_jest "$TMP/t.txt" && pass "toda la API: $(grep -E '^Tests:' "$TMP/t.txt" | tr -s ' ')" || { fail "pruebas de la API"; grep -E "^FAIL|●.*›" "$TMP/t.txt" | head -10; }
(cd "$API" && npx tsc --noEmit -p tsconfig.json > "$TMP/ta.txt" 2>&1) && pass "la API compila sin errores de tipos" || { fail "errores de tipos en la API"; head "$TMP/ta.txt"; }

echo "3. Contra PostgreSQL real (Criterios 1, 2 y 4)"
if docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js avisos-chat --testTimeout=120000 > "$TMP/i.txt" 2>&1)
  verde_jest "$TMP/i.txt" && pass "avisos-chat.int-spec: $(grep -E '^Tests:' "$TMP/i.txt" | tr -s ' ') (el mensaje en chat_mensajes con su etiqueta, el Firmante dado de baja, el correo que falla y se reintenta)" || { fail "pruebas de integración de avisos por el chat"; tail -30 "$TMP/i.txt"; }
else
  omit "la base no responde (npm run db:up): sin pruebas de integración"
fi

echo "4. La web: tipos y todas las pruebas"
(cd "$WEB" && npx tsc --noEmit -p . > "$TMP/tw.txt" 2>&1) && pass "la web compila sin errores de tipos" || { fail "errores de tipos"; head "$TMP/tw.txt"; }
(cd "$WEB" && NO_COLOR=1 npx vitest run > "$TMP/w.txt" 2>&1)
verde_vitest "$TMP/w.txt" && pass "toda la web:$(grep -E '^ +Tests ' "$TMP/w.txt" | tr -s ' ')" || { fail "pruebas de la web"; tail -20 "$TMP/w.txt"; }

echo "5. En el navegador (Playwright): la Secretaría aprueba y el Firmante lo lee en su chat"
if curl -sk --ssl-no-revoke -o /dev/null --max-time 5 "$WEB_URL" && curl -s -o /dev/null --max-time 5 "$API_URL/health"; then
  if node "$AQUI/RF-16-navegador.cjs" "$TMP" > "$TMP/nav.txt" 2>&1; then
    pass "RF-16-navegador.cjs: $(grep -c '^OK' "$TMP/nav.txt") comprobaciones, ninguna falla"; sed 's/^OK  /       /' "$TMP/nav.txt"
  else fail "RF-16-navegador.cjs"; cat "$TMP/nav.txt"; fi
else
  omit "la web compilada o la API no responden (npm run build -w apps/web && npm run preview -w apps/web, con la API y los datos de demo)"
fi

if [ "$CARGA" -gt 0 ]; then
  echo "6. Carga: $CARGA avisos aprobados seguidos"
  if docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1 && curl -s -o /dev/null --max-time 5 "$API_URL/health"; then
    if node "$AQUI/RF-16-carga.cjs" "$CARGA" > "$TMP/c.txt" 2>&1; then pass "$(grep '^CARGA' "$TMP/c.txt")"; else fail "carga"; cat "$TMP/c.txt"; fi
  else omit "la base o la API no responden: sin carga"; fi
fi
echo "== Resultado: $OK bien, $KO mal, $OMITIDOS omitidos"
[ "$KO" -eq 0 ]
