#!/usr/bin/env bash
# HU-11 / RF-20 (REQ-1795892264624) — El aviso aprobado también le llega a la ECA por un mensaje privado del chat.
#
#   bash docs/pruebas/hu-11-hu-11-notificaciones-automatic/RF-20-entrega.sh
#
# Comprueba el cambio en el código (el aviso sale también por el chat a cada usuario de la ECA y el aviso queda «Enviado» solo si salieron los dos mensajes y el
# correo), las pruebas de la API (las de avisos que se adaptaron y las nuevas: unitarias, por HTTP con roles reales y contra PostgreSQL real, si la base
# responde), los tipos y las pruebas de la web y, si la API y la base responden (API_URL, por defecto http://127.0.0.1:3050/api, con los datos de demo de
# HU-04 RF-02), corre RF-20-recorrido.cjs: un recorrido por la API real con una ECA que recibe el aviso, otra que no ve nada y una ECA sin usuarios que se
# corrige y se reintenta. Al terminar no deja datos.
# Las pruebas contra PostgreSQL necesitan la base levantada (npm run db:up) y, en el entorno, DATABASE_URL, DATABASE_APP_PASSWORD y AUTH_JWT_SECRET.
set -u
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
API="$REPO_ROOT/apps/api"; WEB="$REPO_ROOT/apps/web"; AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_URL="${API_URL:-http://127.0.0.1:3050/api}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OK=0; KO=0; OMITIDOS=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
omit() { echo "  ⏭️  $1"; OMITIDOS=$((OMITIDOS+1)); }
verde_jest() { grep -qE "^Tests:.* passed" "$1" && ! grep -qE "^Tests:.* failed" "$1"; }
verde_vitest() { grep -qE "Tests .* passed" "$1" && ! grep -qE "Tests .* failed" "$1"; }

echo "== HU-11 / RF-20"
echo "1. El cambio está en el código: el aviso sale también por el chat a la ECA (Criterios 1 a 3)"
SERVICIO="$API/src/avisos/avisos.service.ts"
grep -q "'chat_eca'" "$API/src/avisos/avisos.types.ts" && pass "hay un canal nuevo de envío, chat_eca (uno por cada usuario de la ECA)" || fail "falta el canal chat_eca en avisos.types.ts"
grep -q "private async enviarPorChatALaEca" "$SERVICIO" && grep -q "if (!yaSalio('chat_eca'))" "$SERVICIO" && pass "AvisosService le manda el aviso a la ECA por el chat al aprobar, y un reintento no lo repite si ya salió" || fail "AvisosService no manda el aviso a la ECA por el chat"
grep -q "La ECA no tiene usuario en el chat." "$SERVICIO" && pass "si la ECA no tiene usuario, el envío falla con el motivo escrito (el aviso no se pierde)" || fail "falta el motivo «La ECA no tiene usuario en el chat.»"
grep -q "chatOk && chatEcaOk && !emailFallo" "$SERVICIO" && pass "el aviso queda «Enviado» solo si salieron el mensaje al Firmante, el de la ECA y el correo" || fail "estadoTrasEnviar no exige el mensaje a la ECA"
grep -q "chat_eca: 'Chat a la ECA'" "$WEB/src/avisos/avisos.ts" && pass "la bandeja de la web nombra el canal nuevo («Chat a la ECA»)" || fail "la web no nombra el canal chat_eca"
grep -q "enviarMensajeAlerta" "$SERVICIO" && fail "AvisosService volvió a llamar al conector de WhatsApp" || pass "AvisosService sigue sin mandar ningún WhatsApp"

echo "2. Pruebas de la API de avisos: las que se adaptaron y las nuevas (Criterios 1 a 5)"
(cd "$API" && NO_COLOR=1 npx jest avisos-chat-eca > "$TMP/n.txt" 2>&1)
verde_jest "$TMP/n.txt" && pass "avisos-chat-eca.spec (unitaria) y avisos-chat-eca.e2e-spec (por HTTP con roles reales), nuevas: $(grep -E '^Tests:' "$TMP/n.txt" | tr -s ' ')" || { fail "pruebas nuevas del aviso a la ECA por el chat"; tail -30 "$TMP/n.txt"; }
(cd "$API" && NO_COLOR=1 npx jest avisos aviso- informe-aviso pdf-legal whatsapp-proveedor fallas-persistencia > "$TMP/a.txt" 2>&1)
verde_jest "$TMP/a.txt" && pass "todas las de avisos, enlace, correo con PDF, RF-14 y WhatsApp: $(grep -E '^Tests:' "$TMP/a.txt" | tr -s ' ')" || { fail "pruebas de avisos"; tail -30 "$TMP/a.txt"; }
(cd "$API" && NO_COLOR=1 npx jest > "$TMP/t.txt" 2>&1)
verde_jest "$TMP/t.txt" && pass "toda la API: $(grep -E '^Tests:' "$TMP/t.txt" | tr -s ' ')" || { fail "pruebas de la API"; grep -E "^FAIL|●.*›" "$TMP/t.txt" | head -10; }
(cd "$API" && npx tsc --noEmit -p tsconfig.json > "$TMP/ta.txt" 2>&1) && pass "la API compila sin errores de tipos" || { fail "errores de tipos en la API"; head "$TMP/ta.txt"; }

echo "3. Contra PostgreSQL real (Criterios 1 a 3)"
if docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js avisos-chat --testTimeout=120000 > "$TMP/i.txt" 2>&1)
  verde_jest "$TMP/i.txt" && pass "avisos-chat-eca.int-spec y avisos-chat.int-spec: $(grep -E '^Tests:' "$TMP/i.txt" | tr -s ' ') (el mensaje de cada usuario de la ECA en chat_mensajes con su etiqueta, la ECA sin usuarios que se reintenta sin duplicar, el correo que falla y se reintenta)" || { fail "pruebas de integración de avisos por el chat"; tail -30 "$TMP/i.txt"; }
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js chat- --testTimeout=120000 > "$TMP/ic.txt" 2>&1)
  verde_jest "$TMP/ic.txt" && pass "todas las de integración del chat siguen en verde: $(grep -E '^Tests:' "$TMP/ic.txt" | tr -s ' ')" || { fail "pruebas de integración del chat"; grep -E "^FAIL|●.*›" "$TMP/ic.txt" | head -10; }
else
  omit "la base no responde (npm run db:up): sin pruebas de integración"
fi

echo "4. La web: tipos y todas las pruebas"
(cd "$WEB" && npx tsc --noEmit -p . > "$TMP/tw.txt" 2>&1) && pass "la web compila sin errores de tipos" || { fail "errores de tipos"; head "$TMP/tw.txt"; }
(cd "$WEB" && NO_COLOR=1 npx vitest run > "$TMP/w.txt" 2>&1)
verde_vitest "$TMP/w.txt" && pass "toda la web:$(grep -E '^ +Tests ' "$TMP/w.txt" | tr -s ' ')" || { fail "pruebas de la web"; tail -20 "$TMP/w.txt"; }

echo "5. Recorrido por la API real: la ECA recibe el aviso por el chat, otra ECA no ve nada y una ECA sin usuarios se corrige y se reintenta"
if curl -s -o /dev/null --max-time 5 "$API_URL/health" && docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  if node "$AQUI/RF-20-recorrido.cjs" > "$TMP/rec.txt" 2>&1; then pass "RF-20-recorrido.cjs: $(grep -c '^OK' "$TMP/rec.txt") comprobaciones, ninguna falla"; sed 's/^OK  /       /' "$TMP/rec.txt"
  else fail "RF-20-recorrido.cjs"; cat "$TMP/rec.txt"; fi
else
  omit "la API o la base no responden (npm run db:up && npm run dev, con los datos de demo de HU-04 RF-02): sin recorrido"
fi

echo "== Resultado: $OK bien, $KO mal, $OMITIDOS omitidos"
[ "$KO" -eq 0 ]
