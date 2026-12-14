#!/usr/bin/env bash
# HU-20 RF-03: el teléfono de «Usuarios y permisos», de punta a punta contra la app levantada y su PostgreSQL.
# Crea sus propios usuarios (con un prefijo único por corrida) y los borra al terminar, pase o falle.
#
# Uso, con `npm run db:up` y `npm run dev` andando:
#   ADMIN_PASS='…' bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-03-entrega.sh
#   ADMIN_PASS='…' bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-03-entrega.sh --carga 200
#
# Variables: ADMIN_PASS (obligatoria; la clave está en las condiciones previas del Test, no en el repositorio),
# ADMIN_USER (demo.admin), API_URL (http://127.0.0.1:3050/api), DB_CONTAINER (mant-asc-db).
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:3050/api}"
ADMIN_USER="${ADMIN_USER:-demo.admin}"
ADMIN_PASS="${ADMIN_PASS:?Definí ADMIN_PASS con la contraseña del Administrador}"
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"

CARGA=0
if [ "${1:-}" = "--carga" ]; then CARGA="${2:?Falta la cantidad: --carga N}"; fi
[[ "$CARGA" =~ ^[0-9]+$ ]] || { echo "--carga espera un número"; exit 2; }

RUN="qa.rf03.$$.$RANDOM"
ECA="ECA QA ${RUN}"
CLAVE_TEMP="Tmp-${RANDOM}${RANDOM}${RANDOM}-Rf03"

sql() { docker exec "$DB_CONTAINER" sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"' _ "$1"; }

limpiar() {
  sql "DELETE FROM usuarios WHERE usuario LIKE '${RUN}.%'" >/dev/null && echo "Limpieza: usuarios de la corrida borrados."
}
trap limpiar EXIT

# Deja el cuerpo en RESP y el código HTTP en STATUS.
pedir() {
  local metodo="$1" ruta="$2" token="${3:-}" cuerpo="${4:-}" salida
  local args=(-s -X "$metodo" -w $'\n%{http_code}')
  [ -n "$token" ] && args+=(-H "Authorization: Bearer ${token}")
  [ -n "$cuerpo" ] && args+=(-H 'Content-Type: application/json' --data-raw "$cuerpo")
  salida="$(curl "${args[@]}" "${API_URL}${ruta}")"
  STATUS="${salida##*$'\n'}"
  RESP="${salida%$'\n'*}"
}

esperar() {
  [ "$STATUS" = "$1" ] || { echo "ERROR: $2: se esperaba HTTP $1 y respondió ${STATUS}: ${RESP}"; exit 1; }
}

igual() {
  [ "$1" = "$2" ] || { echo "ERROR: $3: se esperaba '$2' y vino '$1'"; exit 1; }
  echo "   OK -> $3: '$1'"
}

# Evalúa una expresión de JavaScript sobre RESP (disponible como d).
dato() {
  printf '%s' "$RESP" | node -e 'const d = JSON.parse(require("fs").readFileSync(0, "utf8")); process.stdout.write(String(eval(process.argv[1])));' "$1"
}

entrar() {
  local cuerpo
  cuerpo="$(node -e 'process.stdout.write(JSON.stringify({ usuario: process.argv[1], password: process.argv[2] }))' "$1" "$2")"
  pedir POST /auth/login "" "$cuerpo"
  esperar 200 "ingreso de $1"
  dato d.accessToken
}

# alta <sufijo> <rol> <resto del JSON>
alta() {
  pedir POST /usuarios "$TOKEN_ADMIN" "{\"usuario\":\"${RUN}.$1\",\"nombre\":\"Prueba RF03 $1\",\"rol\":\"$2\",\"password\":\"${CLAVE_TEMP}\"$3}"
  esperar 201 "alta de ${RUN}.$1"
}

# El responsable de la terna: catalogo <rtCalle|firmante|eca> <campo que lo identifica> <valor> <dato a leer>
catalogo() {
  pedir GET /consorcios/responsables "$TOKEN_SEC"
  esperar 200 "GET /consorcios/responsables"
  dato "d.$1.find((p) => p.$2 === '$3').$4"
}

echo "1) Ingreso como ${ADMIN_USER}"
TOKEN_ADMIN="$(entrar "$ADMIN_USER" "$ADMIN_PASS")"

echo "2) Alta de usuarios con y sin teléfono"
alta firmante firmante ",\"email\":\"${RUN}.firmante@demo.com\",\"telefono\":\"  11 4000-0001  \""
ID_FIRMANTE="$(dato d.id)"
igual "$(dato d.telefono)" "11 4000-0001" "teléfono devuelto por el alta, sin espacios de más"
alta rt rt_calle ",\"email\":\"${RUN}.rt@demo.com\",\"telefono\":\"11 4000-0002\""
alta eca eca ",\"email\":\"${RUN}.eca@demo.com\",\"telefono\":\"11 4000-0003\",\"eca\":\"${ECA}\""
alta secretaria secretaria ""
igual "$(dato d.telefono)" "null" "alta sin teléfono"

echo "3) Columna usuarios.telefono en PostgreSQL"
igual "$(sql "SELECT telefono FROM usuarios WHERE usuario = '${RUN}.firmante'")" "11 4000-0001" "columna telefono del firmante"
igual "$(sql "SELECT count(*) FROM usuarios WHERE usuario = '${RUN}.secretaria' AND telefono IS NULL")" "1" "secretaria con telefono NULL"

echo "4) El catálogo de la terna, pedido por Secretaría"
TOKEN_SEC="$(entrar "${RUN}.secretaria" "$CLAVE_TEMP")"
igual "$(catalogo firmante usuario "${RUN}.firmante" telefono)" "11 4000-0001" "teléfono del firmante"
igual "$(catalogo firmante usuario "${RUN}.firmante" email)" "${RUN}.firmante@demo.com" "email del firmante"
igual "$(catalogo rtCalle usuario "${RUN}.rt" telefono)" "11 4000-0002" "teléfono del RT de Calle"
igual "$(catalogo eca nombre "${ECA}" telefono)" "11 4000-0003" "teléfono de la ECA"

echo "5) Editar el teléfono sin tocar el email"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "$TOKEN_ADMIN" '{"telefono":"11 5000-0001"}'
esperar 200 "edición"
igual "$(catalogo firmante usuario "${RUN}.firmante" telefono)" "11 5000-0001" "teléfono editado en la terna"
igual "$(catalogo firmante usuario "${RUN}.firmante" email)" "${RUN}.firmante@demo.com" "email sin cambios"

echo "6) Borrar el teléfono"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "$TOKEN_ADMIN" '{"telefono":null}'
esperar 200 "borrado"
igual "$(catalogo firmante usuario "${RUN}.firmante" telefono)" "null" "teléfono borrado en la terna"

echo "7) Rechazos"
LARGO="$(printf '1%.0s' $(seq 51))"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "$TOKEN_ADMIN" "{\"telefono\":\"${LARGO}\"}"
igual "$STATUS" "400" "teléfono de 51 caracteres"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "$TOKEN_ADMIN" '{}'
igual "$STATUS" "400" "cuerpo sin el campo telefono"
pedir PUT "/usuarios/00000000-0000-4000-8000-000000000000/telefono" "$TOKEN_ADMIN" '{"telefono":"1"}'
igual "$STATUS" "404" "usuario inexistente"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "$TOKEN_SEC" '{"telefono":"1"}'
igual "$STATUS" "403" "edición pedida por Secretaría"
pedir PUT "/usuarios/${ID_FIRMANTE}/telefono" "" '{"telefono":"1"}'
igual "$STATUS" "401" "edición sin sesión"

if [ "$CARGA" -gt 0 ]; then
  echo "8) Carga: ${CARGA} ediciones y ${CARGA} lecturas del catálogo, una detrás de otra"
  TIEMPOS=""
  for i in $(seq "$CARGA"); do
    TIEMPOS+="$(curl -s -o /dev/null -w 'edicion %{http_code} %{time_total}' -X PUT \
      -H "Authorization: Bearer ${TOKEN_ADMIN}" -H 'Content-Type: application/json' \
      --data-raw "{\"telefono\":\"11 6000-${i}\"}" "${API_URL}/usuarios/${ID_FIRMANTE}/telefono")"$'\n'
    TIEMPOS+="$(curl -s -o /dev/null -w 'lectura %{http_code} %{time_total}' \
      -H "Authorization: Bearer ${TOKEN_SEC}" "${API_URL}/consorcios/responsables")"$'\n'
  done
  printf '%s' "$TIEMPOS" | node -e '
    const filas = require("fs").readFileSync(0, "utf8").trim().split("\n").map((l) => l.split(" "));
    let fallos = 0;
    for (const tipo of ["edicion", "lectura"]) {
      const propias = filas.filter((f) => f[0] === tipo);
      const ms = propias.map((f) => Number(f[2]) * 1000).sort((a, b) => a - b);
      const errores = propias.filter((f) => f[1] !== "200").length;
      fallos += errores;
      const promedio = ms.reduce((a, b) => a + b, 0) / ms.length;
      const p95 = ms[Math.ceil(ms.length * 0.95) - 1];
      console.log(`   ${tipo}: ${ms.length} pedidos, ${errores} errores, promedio ${promedio.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, máximo ${ms[ms.length - 1].toFixed(1)} ms`);
    }
    process.exit(fallos > 0 ? 1 : 0);
  '
fi

echo "HU-20 RF-03: todas las verificaciones pasaron."
