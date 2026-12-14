#!/usr/bin/env bash
set -euo pipefail

# Verificación en vivo de HU-20 RF-02 y RF-03 (catálogo de usuarios reales + alta y asignación de terna)
# Uso: bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-02-RF-03-entrega.sh

API_URL="${API_URL:-http://127.0.0.1:3050/api}"
DEMO_PASS="${DEMO_PASS:-Demo-Clave-2026}"

login() {
  local user="$1"
  local pass="$2"
  curl -sf -X POST "${API_URL}/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"usuario\":\"${user}\",\"password\":\"${pass}\"}" | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.accessToken || '');"
}

echo "1) Login como demo.secretaria..."
SEC_TOKEN="$(login demo.secretaria "${DEMO_PASS}")"
test -n "${SEC_TOKEN}"

echo "2) Verificar GET /api/consorcios/responsables como Secretaría (200)..."
RESP_JSON="$(curl -sf -H "Authorization: Bearer ${SEC_TOKEN}" "${API_URL}/consorcios/responsables")"
node -e "
const d = JSON.parse(process.argv[1]);
if (!Array.isArray(d.rtCalle) || !Array.isArray(d.firmante) || !Array.isArray(d.eca)) {
  console.error('Estructura inválida:', d);
  process.exit(1);
}
console.log('   OK -> rtCalle:', d.rtCalle.length, '| firmante:', d.firmante.length, '| eca:', d.eca.length);
" "${RESP_JSON}"

echo "3) Verificar que un RT de Calle recibe 403 en GET /api/consorcios/responsables..."
RT_TOKEN="$(login rt.beto "${DEMO_PASS}")"
HTTP_RT="$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer ${RT_TOKEN}" "${API_URL}/consorcios/responsables")"
if [ "${HTTP_RT}" != "403" ]; then
  echo "ERROR: se esperaba 403 para RT y devolvió ${HTTP_RT}"
  exit 1
fi
echo "   OK -> RT bloqueado con HTTP 403"

echo "4) Verificar que sin sesión devuelve 401..."
HTTP_ANON="$(curl -s -o /dev/null -w "%{http_code}" "${API_URL}/consorcios/responsables")"
if [ "${HTTP_ANON}" != "401" ]; then
  echo "ERROR: se esperaba 401 sin sesión y devolvió ${HTTP_ANON}"
  exit 1
fi
echo "   OK -> Sin sesión devuelve HTTP 401"

echo "✅ Todas las verificaciones de API para HU-20 RF-02/RF-03 pasaron correctamente."
