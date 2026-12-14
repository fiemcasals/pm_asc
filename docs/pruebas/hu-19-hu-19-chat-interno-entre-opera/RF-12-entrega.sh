#!/usr/bin/env bash
# HU-19 / RF-12 (REQ-1795892264215) — La ECA entra al chat: solo conversaciones privadas con la Secretaría, el Administrador y la gente de sus edificios.
#
#   bash docs/pruebas/hu-19-hu-19-chat-interno-entre-opera/RF-12-entrega.sh
#
# Comprueba el cambio en el código (la ECA usa el chat sin el grupo general, sus contactos salen de la terna, la base la limita), las pruebas de la API
# (las que se adaptaron y las nuevas: unitarias, por HTTP con roles reales y contra PostgreSQL real, si la base responde), los tipos y las pruebas de la web
# y, si la API responde (API_URL, por defecto http://127.0.0.1:3050/api, con los datos de demo de HU-04 RF-02), corre RF-12-recorrido.cjs: un recorrido por la
# API real con dos ECA. Al terminar no deja datos.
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

echo "== HU-19 / RF-12"
echo "1. El cambio está en el código (Criterios 1 a 6)"
REPO="$API/src/chat/chat.repository.ts"; SERVICIO="$API/src/chat/chat.service.ts"; MIGRACIONES="$API/src/database/migrations.ts"
grep -q "ROLES_DEL_CHAT: readonly Rol\[\] = \[...ROLES_INTERNOS_DEL_CHAT, 'eca'\]" "$REPO" && pass "la ECA es un rol del chat (ROLES_DEL_CHAT), aparte del equipo interno (ROLES_INTERNOS_DEL_CHAT)" || fail "la ECA no figura en ROLES_DEL_CHAT"
grep -q "function contactosPosibles" "$REPO" && grep -q "r.eca_nombre = \$2" "$REPO" && pass "los contactos salen de la terna de los edificios (roles_edificio), por la empresa de la ECA" || fail "no se arman los contactos desde la terna"
[ "$(grep -c "this.exigirGrupo(usuario)" "$SERVICIO")" -ge 3 ] && pass "el grupo general se cierra a la ECA al leerlo, al escribirle y al marcarlo leído (403)" || fail "el servicio no cierra el grupo en las tres puertas"
grep -q "id: '041_chat_eca'" "$MIGRACIONES" && grep -q "rls_chat_mensajes_eca" "$MIGRACIONES" && grep -q "rls_chat_lecturas_eca" "$MIGRACIONES" && pass "la migración 041 abre la base a la ECA solo en privado (políticas del chat y de las lecturas)" || fail "falta la migración 041_chat_eca"
grep -q "chat_eca_puede_escribirle" "$MIGRACIONES" && pass "la base también limita a quién le puede escribir una ECA (no solo la API)" || fail "falta la regla de escritura de la ECA en la base"

echo "2. Pruebas de la API: las nuevas, las de chat que se adaptaron y todas (Criterios 1 a 7)"
(cd "$API" && NO_COLOR=1 npx jest chat-eca > "$TMP/n.txt" 2>&1)
verde_jest "$TMP/n.txt" && pass "chat-eca.spec (unitaria) y chat-eca.e2e-spec (por HTTP con roles reales y dos ECA), nuevas: $(grep -E '^Tests:' "$TMP/n.txt" | tr -s ' ')" || { fail "pruebas nuevas de la ECA en el chat"; tail -30 "$TMP/n.txt"; }
(cd "$API" && NO_COLOR=1 npx jest chat > "$TMP/c.txt" 2>&1)
verde_jest "$TMP/c.txt" && pass "todas las del chat (HU-19): $(grep -E '^Tests:' "$TMP/c.txt" | tr -s ' ')" || { fail "pruebas del chat"; grep -E "^FAIL|●.*›" "$TMP/c.txt" | head -10; }
(cd "$API" && NO_COLOR=1 npx jest > "$TMP/t.txt" 2>&1)
verde_jest "$TMP/t.txt" && pass "toda la API (incluye el aislamiento entre ECA de HU-15): $(grep -E '^Tests:' "$TMP/t.txt" | tr -s ' ')" || { fail "pruebas de la API"; grep -E "^FAIL|●.*›" "$TMP/t.txt" | head -10; }
(cd "$API" && npx tsc --noEmit -p tsconfig.json > "$TMP/ta.txt" 2>&1) && pass "la API compila sin errores de tipos" || { fail "errores de tipos en la API"; head "$TMP/ta.txt"; }

echo "3. Contra PostgreSQL real (Criterios 1 a 6)"
if docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js chat-eca --testTimeout=120000 > "$TMP/i.txt" 2>&1)
  verde_jest "$TMP/i.txt" && pass "chat-eca.int-spec: $(grep -E '^Tests:' "$TMP/i.txt" | tr -s ' ') (contactos por terna con dos ECA, el grupo en 403, la conversación privada, las fotos y la seguridad por filas de la base)" || { fail "pruebas de integración de la ECA en el chat"; tail -30 "$TMP/i.txt"; }
  (cd "$API" && NO_COLOR=1 npx jest --config jest.int.config.js chat- --testTimeout=120000 > "$TMP/ic.txt" 2>&1)
  verde_jest "$TMP/ic.txt" && pass "todas las de integración del chat siguen en verde: $(grep -E '^Tests:' "$TMP/ic.txt" | tr -s ' ')" || { fail "pruebas de integración del chat"; grep -E "^FAIL|●.*›" "$TMP/ic.txt" | head -10; }
else
  omit "la base no responde (npm run db:up): sin pruebas de integración"
fi

echo "4. La web: tipos y todas las pruebas (esta tarea no cambia la pantalla: es RF-13)"
(cd "$WEB" && npx tsc --noEmit -p . > "$TMP/tw.txt" 2>&1) && pass "la web compila sin errores de tipos" || { fail "errores de tipos"; head "$TMP/tw.txt"; }
(cd "$WEB" && NO_COLOR=1 npx vitest run > "$TMP/w.txt" 2>&1)
verde_vitest "$TMP/w.txt" && pass "toda la web:$(grep -E '^ +Tests ' "$TMP/w.txt" | tr -s ' ')" || { fail "pruebas de la web"; tail -20 "$TMP/w.txt"; }

echo "5. Recorrido por la API real: dos ECA (Criterios 1 a 5)"
if curl -s -o /dev/null --max-time 5 "$API_URL/health" && docker exec mant-asc-db pg_isready -U ascensores >/dev/null 2>&1; then
  if node "$AQUI/RF-12-recorrido.cjs" > "$TMP/rec.txt" 2>&1; then pass "RF-12-recorrido.cjs: $(grep -c '^OK' "$TMP/rec.txt") comprobaciones, ninguna falla"; sed 's/^OK  /       /' "$TMP/rec.txt"
  else fail "RF-12-recorrido.cjs"; cat "$TMP/rec.txt"; fi
else
  omit "la API o la base no responden (npm run db:up && npm run dev, con los datos de demo de HU-04 RF-02): sin recorrido"
fi

echo "== Resultado: $OK bien, $KO mal, $OMITIDOS omitidos"
[ "$KO" -eq 0 ]
