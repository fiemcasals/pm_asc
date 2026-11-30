#!/usr/bin/env bash
# HU-05 / RF-01 — API de monitoreo del backoffice: GET /api/backoffice/monitoreo y POST /api/backoffice/remito-eca.
#
#   bash docs/pruebas/hu-05-hu-05-tablero-dinamico-de-moni/RF-01-entrega.sh
#
# Requiere `npm run db:up`, la API levantada (npm run dev con DATABASE_APP_PASSWORD y AUTH_JWT_SECRET) y los datos de demostración:
# bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
# Entra como demo.secretaria y un RT temporal (demo.rt.backoffice, se borra). Deja la base sin los remitos que registra.
# BASE_URL por defecto http://127.0.0.1:3050 (la API directa).
#
# HU-08 RF-10: antes probaba con las máquinas de ejemplo (Callao M1, Santa Fe M1 y M2, Corrientes M1 y M2), que la API con base ya
# no tiene. Ahora arma los mismos cinco equipos en tres edificios propios «DP H05RF01 …» (con las mismas ECAs, fechas de visita y estados,
# cargadas por el RT con un informe de visita) y los borra al terminar. Las consultas del listado llevan eca=h05rf01 para mirar sólo esos
# cinco: la base tiene además los equipos de los datos de demo. Las comprobaciones son las mismas.
# La del equipo «Advertencia» (Callao M1 en el ejemplo) no se puede reproducir: hoy ningún flujo de la API deja una máquina en ese
# estado (una visita fallida no lo cambia), así que esas dos comprobaciones fallan. Ver docs/decisiones/2026-11-30-scripts-de-entrega-con-equipos-propios/README.md.

set -u
BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"
DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
TMP="$(mktemp -d)"
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1"; }
json() { node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(eval(process.argv[2]))' "$1" "$2"; }
login() { printf '{"usuario":"%s","password":"Demo-Clave-2026"}' "$1" > "$TMP/l.json"; curl -s -o "$TMP/lr.json" -X POST -H 'Content-Type: application/json' -d @"$TMP/l.json" "$BASE_URL/api/auth/login"; json "$TMP/lr.json" 'b.accessToken'; }
http() { # http <token> <metodo> <ruta> [cuerpo] → código en $CODE, cuerpo en $TMP/r.json
  if [ -n "${4:-}" ]; then printf '%s' "$4" > "$TMP/b.json"; CODE="$(curl -s -o "$TMP/r.json" -w '%{http_code}' -X "$2" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d @"$TMP/b.json" "$BASE_URL$3")";
  else CODE="$(curl -s -o "$TMP/r.json" -w '%{http_code}' -X "$2" -H "Authorization: Bearer $1" "$BASE_URL$3")"; fi
}
. "$(dirname "${BASH_SOURCE[0]}")/../_comun/datos-propios.sh"
limpiar() { sql "delete from remitos_eca where enviado_por = 'demo.secretaria'; delete from usuarios where usuario='demo.rt.backoffice'" >/dev/null; dp_limpiar; rm -rf "$TMP"; }
trap limpiar EXIT

echo "== HU-05 / RF-01 contra $BASE_URL"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
HASH="$(cd "$REPO_ROOT" && node -e 'console.log(require("bcryptjs").hashSync("Demo-Clave-2026",4))')"
sql "delete from remitos_eca where enviado_por = 'demo.secretaria'; delete from usuarios where usuario='demo.rt.backoffice'" >/dev/null
sql "insert into usuarios (usuario, nombre, rol, password_hash) values ('demo.rt.backoffice','demo.rt.backoffice','rt_calle','$HASH')" >/dev/null

# Los cinco equipos del ejemplo, en edificios propios. Callao: visita fallida (era la «Advertencia»); Santa Fe M1 y M2 y Corrientes M1:
# recorridos con las fechas de antes; Corrientes M2: sin visita.
dp_iniciar H05RF01
dp_usuario dp.h05rf01.german rt_calle
dp_usuario dp.h05rf01.rt rt_calle
dp_usuario dp.h05rf01.gonza firmante
dp_edificio CALLAO "DP H05RF01 Callao" "Av. Callao H05RF01 850, CABA" dp.h05rf01.german dp.h05rf01.gonza "Elevadores San Martín H05RF01" M1
dp_edificio SANTAFE "DP H05RF01 Santa Fe" "Av. Santa Fe H05RF01 3200, CABA" dp.h05rf01.rt dp.h05rf01.gonza "MAICON Mantenimiento H05RF01" M1 M2
dp_edificio CORR "DP H05RF01 Corrientes" "Av. Corrientes H05RF01 1234, CABA" dp.h05rf01.rt dp.h05rf01.gonza "Conservación Porteña H05RF01" M1 M2
RT_GERMAN="$(dp_login dp.h05rf01.german)"; RT_OTRO="$(dp_login dp.h05rf01.rt)"
dp_informe "$RT_OTRO" SANTAFE "2026-11-05T09:00:00Z" M1
dp_informe "$RT_OTRO" SANTAFE "2026-11-05T09:45:00Z" M2
dp_informe "$RT_OTRO" CORR "2026-11-04T10:30:00Z" M1
dp_visita_fallida "$RT_GERMAN" CALLAO

SEC="$(login demo.secretaria)"; RT="$(login demo.rt.backoffice)"
{ [ -n "$SEC" ] && [ "$SEC" != "undefined" ] && [ -n "$RT" ] && [ "$RT" != "undefined" ]; } || { echo "  ❌ no pude ingresar: corré antes RF-02-datos-demo.sh"; exit 1; }
URL="/api/backoffice/monitoreo"
SOLO="eca=h05rf01"   # sólo los cinco equipos de este script

echo "1. GET /api/backoffice/monitoreo: listado paginado y filtrable, con el estado de la visita"
http "$SEC" GET "$URL?$SOLO"
[ "$CODE" = "200" ] && [ "$(json "$TMP/r.json" 'b.total+"|"+b.pagina+"|"+b.porPagina+"|"+b.totalPaginas')" = "5|1|20|1" ] && pass "200 con total 5, página 1 de 1 (20 por página)" || fail "listado → $CODE $(head -c 300 "$TMP/r.json")"
[ "$(json "$TMP/r.json" 'b.items.map(f=>f.maquinaId).join(",")')" = "$CALLAO_M1,$SANTAFE_M2,$SANTAFE_M1,$CORR_M1,$CORR_M2" ] && pass "lo más reciente primero y el equipo sin visita al final" || fail "orden: $(json "$TMP/r.json" 'b.items.map(f=>f.consorcio+" "+f.codigoAGC).join(", ")')"
[ "$(json "$TMP/r.json" 'const f=b.items.find(x=>x.consorcio==="DP H05RF01 Callao");[f.direccion,f.eca,f.inspector,f.estadoVisita,f.firmante].join("|")')" = "Av. Callao H05RF01 850, CABA|Elevadores San Martín H05RF01|dp.h05rf01.german|Advertencia|dp.h05rf01.gonza" ] && pass "cada fila trae dirección, ECA, inspector, estado de visita y firmante" || fail "fila: $(json "$TMP/r.json" 'const f=b.items.find(x=>x.consorcio==="DP H05RF01 Callao");[f.direccion,f.eca,f.inspector,f.estadoVisita,f.firmante].join("|")')"
http "$SEC" GET "$URL?$SOLO&direccion=CORRI%C3%89NTES"; [ "$(json "$TMP/r.json" 'b.total')" = "2" ] && pass "filtro por dirección (sin importar mayúsculas ni tildes): 2 de Corrientes" || fail "dirección"
http "$SEC" GET "$URL?eca=porte%C3%B1a%20h05rf01"; [ "$(json "$TMP/r.json" 'b.total')" = "2" ] && pass "filtro por ECA: 2 de Conservación Porteña" || fail "eca"
http "$SEC" GET "$URL?$SOLO&inspector=german"; [ "$(json "$TMP/r.json" 'b.total+"|"+(b.items[0]||{}).inspector')" = "1|dp.h05rf01.german" ] && pass "filtro por inspector: 1 (dp.h05rf01.german)" || fail "inspector"
http "$SEC" GET "$URL?$SOLO&estado=Recorrida"; [ "$(json "$TMP/r.json" 'b.total')" = "3" ] && pass "filtro por estado de visita Recorrida: 3" || fail "estado"
http "$SEC" GET "$URL?eca=maicon%20mantenimiento%20h05rf01&estado=Recorrida"; [ "$(json "$TMP/r.json" 'b.total')" = "2" ] && pass "los filtros se combinan: MAICON y Recorrida → 2" || fail "combinados"
http "$SEC" GET "$URL?$SOLO&porPagina=2&pagina=3"; [ "$(json "$TMP/r.json" 'b.items.length+"|"+b.totalPaginas')" = "1|3" ] && pass "paginación: con 2 por página son 3 páginas y la tercera trae 1" || fail "paginación"
http "$SEC" GET "$URL?estado=Aprobada"; [ "$CODE" = "400" ] && pass "un estado que no existe → 400" || fail "estado inválido → $CODE"
http "$SEC" GET "$URL?porPagina=500"; [ "$CODE" = "400" ] && pass "porPagina mayor que 100 → 400" || fail "porPagina → $CODE"
http "$RT" GET "$URL"; [ "$CODE" = "403" ] && pass "el RT no ve el monitoreo (403)" || fail "RT → $CODE"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL$URL")" = "401" ] && pass "sin sesión → 401" || fail "sin sesión"

echo "2. POST /api/backoffice/remito-eca: registra el envío del remito digital a la ECA"
http "$SEC" GET "$URL?$SOLO"; VISITA_SF1="$(json "$TMP/r.json" "(b.items.find(f=>f.maquinaId==='$SANTAFE_M1')||{}).id")"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$SANTAFE_M1\"}"
[ "$CODE" = "201" ] && [ "$(json "$TMP/r.json" 'b.visitaId+"|"+b.eca+"|"+b.enviadoPor')" = "$VISITA_SF1|MAICON Mantenimiento H05RF01|demo.secretaria" ] && pass "201: queda la visita, la ECA y quién lo mandó" || fail "remito → $CODE $(head -c 300 "$TMP/r.json")"
[ "$(sql "select enviado_por||'|'||(enviado_en > now() - interval '5 minutes') from remitos_eca where visita_id='$VISITA_SF1'")" = "demo.secretaria|true" ] && pass "quedó guardado en la base con la fecha y hora" || fail "no está en la base"
http "$SEC" GET "$URL?$SOLO&direccion=santa%20fe"
[ "$(json "$TMP/r.json" "((b.items.find(f=>f.maquinaId==='$SANTAFE_M1')||{}).remito||{}).enviadoPor")" = "demo.secretaria" ] && pass "la fila del listado muestra el remito enviado" || fail "la fila no lo muestra"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$SANTAFE_M1\"}"; [ "$CODE" = "409" ] && grep -q "ya se mandó" "$TMP/r.json" && pass "el mismo remito no se manda dos veces (409 con el envío anterior)" || fail "duplicado → $CODE"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$CORR_M2\"}"; [ "$CODE" = "409" ] && pass "un equipo «Pendiente de Visita» no tiene remito (409)" || fail "sin visita → $CODE"
http "$SEC" POST /api/backoffice/remito-eca '{"maquinaId":"NO-EXISTE"}'; [ "$CODE" = "404" ] && pass "un equipo que no existe → 404" || fail "inexistente → $CODE"
http "$SEC" POST /api/backoffice/remito-eca '{}'; [ "$CODE" = "400" ] && pass "sin maquinaId → 400" || fail "sin maquinaId → $CODE"
http "$RT" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$CALLAO_M1\"}"; [ "$CODE" = "403" ] && pass "el RT no registra remitos (403)" || fail "RT remito → $CODE"
ERR="$(printf "begin; set local role ascensores_app; select set_config('app.rol_actual','administrador',true); update remitos_eca set enviado_por='otro'; rollback;" | docker exec -i "$DB_CONTAINER" psql -U ascensores -d ascensores 2>&1)"
echo "$ERR" | grep -q "permission denied" && pass "el remito enviado no se edita desde la aplicación (la base lo rechaza)" || fail "UPDATE: $ERR"

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
