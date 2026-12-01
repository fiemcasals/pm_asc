#!/usr/bin/env bash
# Script de verificación en vivo — HU-01 RF-07: Geocodificación automática con USIG (GCBA)
# Requiere API levantada (BASE_URL, por defecto http://127.0.0.1:3050) y datos de demo (demo.secretaria / rt.beto).
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"
CLAVE="Demo-Clave-2026"
OK=0
FAIL=0

pass() { echo "  ✅ $1"; OK=$((OK + 1)); }
fail() { echo "  ❌ $1"; FAIL=$((FAIL + 1)); }

echo "=== HU-01 RF-07 · Verificación en vivo ($BASE_URL) ==="

# 1. Sin sesión -> 401
CODE="$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/consorcios/geocodificar?direccion=Av.%20Callao%20450")"
[ "$CODE" = "401" ] && pass "Sin sesión responde 401" || fail "Sin sesión devolvió $CODE (esperado 401)"

# 2. Login Secretaría y RT
TOKEN_SEC="$(curl -s -X POST -H 'Content-Type: application/json' -d "{\"usuario\":\"demo.secretaria\",\"password\":\"$CLAVE\"}" "$BASE_URL/api/auth/login" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(d.accessToken||"")')"
TOKEN_RT="$(curl -s -X POST -H 'Content-Type: application/json' -d "{\"usuario\":\"rt.beto\",\"password\":\"$CLAVE\"}" "$BASE_URL/api/auth/login" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(d.accessToken||"")')"
[ -n "$TOKEN_SEC" ] && pass "Ingreso como demo.secretaria" || { fail "No se pudo ingresar como demo.secretaria"; exit 1; }

# 3. RT de Calle -> 403
CODE_RT="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN_RT" "$BASE_URL/api/consorcios/geocodificar?direccion=Av.%20Callao%20450")"
[ "$CODE_RT" = "403" ] && pass "RT de Calle recibe 403" || fail "RT de Calle recibió $CODE_RT (esperado 403)"

# 4. Dirección inválida (<3 chars) -> 400
CODE_BAD="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN_SEC" "$BASE_URL/api/consorcios/geocodificar?direccion=ab")"
[ "$CODE_BAD" = "400" ] && pass "Dirección corta responde 400" || fail "Dirección corta respondió $CODE_BAD (esperado 400)"

# 5. Dirección válida en CABA -> 200 con coordenadas exactas de USIG
RESP_GEO="$(curl -s -H "Authorization: Bearer $TOKEN_SEC" "$BASE_URL/api/consorcios/geocodificar?direccion=Av.%20Callao%20450")"
ESTADO="$(printf '%s' "$RESP_GEO" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(d.estado||"")')"
LAT="$(printf '%s' "$RESP_GEO" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(d.resultados?.[0]?.ubicacion?.latitud||"")')"
if [ "$ESTADO" = "ok" ] && [ -n "$LAT" ]; then
  pass "USIG geocodificó Av. Callao 450 (lat=$LAT)"
else
  fail "Respuesta inesperada de USIG: $RESP_GEO"
fi

echo "Resumen: $OK ok · $FAIL con error"
[ "$FAIL" -eq 0 ]
