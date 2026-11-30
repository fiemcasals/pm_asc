#!/usr/bin/env bash
# HU-05 / RF-02 — Tablero dinámico de monitoreo (backoffice): lo que la pantalla le pide a la API.
#
#   bash docs/pruebas/hu-05-hu-05-tablero-dinamico-de-moni/RF-02-entrega.sh
#
# Requiere `npm run db:up`, la API levantada (npm run dev con DATABASE_APP_PASSWORD y AUTH_JWT_SECRET) y los datos de demostración:
# bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh
# La tabla, los filtros en tiempo real, el visor y los botones son de la pantalla (probados en apps/web/src/backoffice/monitoreo.test.ts y en
# el navegador: Secretaría › pestaña «Monitoreo»). Acá se verifica lo que la API le da al visor y las acciones: GET .../visitas/:maquinaId,
# POST .../remito-eca y POST .../reclamo-admin. Deja la base sin los remitos ni reclamos que registra. BASE_URL por defecto http://127.0.0.1:3050.
#
# HU-08 RF-10: antes probaba con las máquinas de ejemplo (MAQ-CALLAO-M1, MAQ-SANTAFE-M1/M2, MAQ-CORRIENTES-M1/M2), que la API con base ya
# no tiene. Ahora arma los mismos cinco equipos en edificios propios «DP H05RF02 …» (mismas ECAs, fechas y estados: informe de visita del
# RT, y un reporte de parada con foto para la cabina trabada de Santa Fe M2) y los borra al terminar. Las consultas del listado llevan
# eca=h05rf02 para mirar sólo esos cinco. Las comprobaciones son las mismas. Las que no pueden pasar con datos reales, y por qué:
#   - las que piden una visita en «Advertencia» (Callao): hoy ningún flujo deja una máquina en ese estado → HU-07 RF-08 (REQ-1796069211848);
#   - las que piden 4 ítems de checklist en la alerta: ningún flujo carga el checklist de una alerta (sólo lo tenía el ejemplo);
#   - «una foto vacía no cuenta»: la API ya no acepta un informe con la foto de cables vacía (HU-18 RF-02), así que no se puede armar.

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
limpiar() { sql "delete from remitos_eca where enviado_por = 'demo.secretaria'; delete from reclamos_admin where reclamado_por = 'demo.secretaria'; delete from usuarios where usuario='demo.rt.tablero'" >/dev/null; dp_limpiar; rm -rf "$TMP"; }
trap limpiar EXIT

echo "== HU-05 / RF-02 contra $BASE_URL"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
HASH="$(cd "$REPO_ROOT" && node -e 'console.log(require("bcryptjs").hashSync("Demo-Clave-2026",4))')"
sql "delete from remitos_eca where enviado_por = 'demo.secretaria'; delete from reclamos_admin where reclamado_por = 'demo.secretaria'; delete from usuarios where usuario='demo.rt.tablero'" >/dev/null
sql "insert into usuarios (usuario, nombre, rol, password_hash) values ('demo.rt.tablero','demo.rt.tablero','rt_calle','$HASH')" >/dev/null
# Los cinco equipos del ejemplo, en edificios propios (ver la cabecera).
dp_iniciar H05RF02
dp_usuario dp.h05rf02.german rt_calle
dp_usuario dp.h05rf02.rt rt_calle
dp_usuario dp.h05rf02.gonza firmante
dp_edificio CALLAO "DP H05RF02 Callao" "Av. Callao H05RF02 850, CABA" dp.h05rf02.german dp.h05rf02.gonza "Elevadores San Martín H05RF02" M1
dp_edificio SANTAFE "DP H05RF02 Santa Fe" "Av. Santa Fe H05RF02 3200, CABA" dp.h05rf02.rt dp.h05rf02.gonza "MAICON Mantenimiento H05RF02" M1 M2
dp_edificio CORR "DP H05RF02 Corrientes" "Av. Corrientes H05RF02 1234, CABA" dp.h05rf02.rt dp.h05rf02.gonza "Conservación Porteña H05RF02" M1 M2
RT_GERMAN="$(dp_login dp.h05rf02.german)"; RT_OTRO="$(dp_login dp.h05rf02.rt)"
dp_informe "$RT_OTRO" SANTAFE "2026-11-05T09:00:00Z" M1
dp_informe "$RT_OTRO" SANTAFE "2026-11-05T09:45:00Z" M2
dp_informe "$RT_OTRO" CORR "2026-11-04T10:30:00Z" M1
dp_visita_fallida "$RT_GERMAN" CALLAO
dp_api "$RT_OTRO" POST /api/paradas "{\"maquinaId\":\"$SANTAFE_M2\",\"estado\":\"Fuera de Servicio\",\"causa\":\"Cabina trabada\",\"fotos\":[\"data:image/jpeg;base64,AAAA\"]}"
[ "$DP_CODE" = "201" ] || { echo "  ❌ no pude cargar la parada de Santa Fe M2: $DP_CODE"; exit 2; }
SOLO="eca=h05rf02"   # sólo los cinco equipos de este script

SEC="$(login demo.secretaria)"; RT="$(login demo.rt.tablero)"
{ [ -n "$SEC" ] && [ "$SEC" != "undefined" ] && [ -n "$RT" ] && [ "$RT" != "undefined" ]; } || { echo "  ❌ no pude ingresar: corré antes RF-02-datos-demo.sh"; exit 1; }

echo "1. La tabla: columnas y datos de cada fila (dirección, inspector, estado, fecha/hora, checklist, firmante, acciones)"
http "$SEC" GET "/api/backoffice/monitoreo?$SOLO"
[ "$(json "$TMP/r.json" "const f=b.items.find(x=>x.maquinaId==='$SANTAFE_M1');[f.direccion,f.inspector,f.estadoVisita,f.fecha,f.itemsChecklist,f.fotos,f.firmante,f.autorizada,f.remito,f.reclamo].join('|')")" = "Av. Santa Fe H05RF02 3200, CABA|dp.h05rf02.rt|Recorrida|2026-11-05T09:00:00.000Z|4|2|dp.h05rf02.gonza|false||" ] && pass "cada fila trae dirección, inspector, estado, fecha y hora, 4 ítems de checklist y 2 fotos, firmante y su autorización" || fail "fila: $(json "$TMP/r.json" "const f=b.items.find(x=>x.maquinaId==='$SANTAFE_M1');[f.direccion,f.inspector,f.estadoVisita,f.fecha,f.itemsChecklist,f.fotos,f.firmante,f.autorizada,f.remito,f.reclamo].join('|')")"
[ "$(json "$TMP/r.json" 'b.items.map(f=>f.estadoVisita).join(",")')" = "Advertencia,Recorrida,Recorrida,Recorrida,Pendiente de Visita" ] && pass "los estados que decide la acción: Advertencia, Recorrida y Pendiente de Visita" || fail "estados: $(json "$TMP/r.json" 'b.items.map(f=>f.estadoVisita).join(",")')"

echo "2. El visor de fotos e informe"
http "$SEC" GET "/api/backoffice/visitas/$SANTAFE_M1"
[ "$CODE" = "200" ] && [ "$(json "$TMP/r.json" 'b.fotos.map(f=>f.etiqueta).join(",")+"|"+b.checklist.length+"|"+b.checklist[0].estado')" = "Cables,Frente de cabina y botonera|4|Critico" ] && pass "el detalle trae las fotos (cables y frente) y los 4 ítems de checklist con su estado" || fail "detalle → $CODE $(head -c 300 "$TMP/r.json")"
http "$SEC" GET "/api/backoffice/visitas/$SANTAFE_M2"
[ "$(json "$TMP/r.json" 'b.fotos.map(f=>f.etiqueta).join(",")')" = "Frente de cabina y botonera,Cabina trabada" ] && pass "una foto vacía no cuenta y la de la cabina trabada se suma" || fail "fotos de Santa Fe M2: $(json "$TMP/r.json" 'b.fotos.map(f=>f.etiqueta).join(",")')"
http "$SEC" GET "/api/backoffice/visitas/$CALLAO_M1"
[ "$(json "$TMP/r.json" 'b.fotos.length+"|"+b.checklist.length')" = "0|0" ] && pass "una visita sin fotos ni checklist trae listas vacías" || fail "Callao"
http "$SEC" GET "/api/backoffice/visitas/NO-EXISTE"; [ "$CODE" = "404" ] && pass "un equipo que no existe → 404" || fail "inexistente → $CODE"
http "$RT" GET "/api/backoffice/visitas/$SANTAFE_M1"; [ "$CODE" = "403" ] && pass "el RT no ve el visor (403)" || fail "RT → $CODE"

echo "3. «Enviar Remito a ECA» (visita Recorrida)"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$CORR_M1\"}"
[ "$CODE" = "201" ] && pass "el remito de una visita Recorrida se registra (201)" || fail "remito → $CODE $(head -c 200 "$TMP/r.json")"
http "$SEC" GET "/api/backoffice/monitoreo?$SOLO&direccion=corrientes"
[ "$(json "$TMP/r.json" "((b.items.find(x=>x.maquinaId==='$CORR_M1')||{}).remito||{}).enviadoPor")" = "demo.secretaria" ] && pass "la fila pasa a mostrar «Remito enviado» con quién lo mandó (la pantalla ya no ofrece el botón)" || fail "la fila no muestra el remito"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$CORR_M1\"}"; [ "$CODE" = "409" ] && pass "mandarlo de nuevo → 409" || fail "repetido → $CODE"

echo "4. «Reclamar a Admin» (visita con Advertencia)"
http "$SEC" GET "/api/backoffice/monitoreo?$SOLO&direccion=callao"; VISITA_CALLAO="$(json "$TMP/r.json" '(b.items[0]||{}).id')"
http "$SEC" POST /api/backoffice/reclamo-admin "{\"maquinaId\":\"$CALLAO_M1\"}"
[ "$CODE" = "201" ] && [ "$(json "$TMP/r.json" 'b.administracion+"|"+b.reclamadoPor')" = "Admin DP|demo.secretaria" ] && pass "el reclamo se registra a la administración del consorcio, a nombre de quien lo hizo" || fail "reclamo → $CODE $(head -c 200 "$TMP/r.json")"
[ "$(sql "select reclamado_por||'|'||(reclamado_en > now() - interval '5 minutes') from reclamos_admin where visita_id='$VISITA_CALLAO'")" = "demo.secretaria|true" ] && pass "quedó guardado en la base con la fecha y hora" || fail "no está en la base"
http "$SEC" GET "/api/backoffice/monitoreo?$SOLO&direccion=callao"
[ "$(json "$TMP/r.json" '((b.items[0]||{}).reclamo||{}).administracion')" = "Admin DP" ] && pass "la fila pasa a mostrar «Reclamo enviado»" || fail "la fila no muestra el reclamo"
http "$SEC" POST /api/backoffice/reclamo-admin "{\"maquinaId\":\"$CALLAO_M1\"}"; [ "$CODE" = "409" ] && pass "reclamarlo de nuevo → 409" || fail "reclamo repetido → $CODE"
http "$SEC" POST /api/backoffice/reclamo-admin "{\"maquinaId\":\"$SANTAFE_M1\"}"; [ "$CODE" = "409" ] && pass "una visita Recorrida no se reclama (409): el botón sólo aparece con Advertencia" || fail "reclamo a Recorrida → $CODE"
http "$SEC" POST /api/backoffice/reclamo-admin "{\"maquinaId\":\"$CORR_M2\"}"; [ "$CODE" = "409" ] && pass "un equipo Pendiente de Visita no tiene acción (409)" || fail "pendiente → $CODE"
http "$SEC" POST /api/backoffice/remito-eca "{\"maquinaId\":\"$CALLAO_M1\"}"; [ "$CODE" = "201" ] && pass "(el remito de la visita con advertencia no se frena en la API; la pantalla sólo ofrece el reclamo)" || fail "remito Callao → $CODE"
http "$RT" POST /api/backoffice/reclamo-admin "{\"maquinaId\":\"$CALLAO_M1\"}"; [ "$CODE" = "403" ] && pass "el RT no reclama (403)" || fail "RT reclamo → $CODE"
ERR="$(printf "begin; set local role ascensores_app; select set_config('app.rol_actual','administrador',true); delete from reclamos_admin; rollback;" | docker exec -i "$DB_CONTAINER" psql -U ascensores -d ascensores 2>&1)"
echo "$ERR" | grep -q "permission denied" && pass "el reclamo registrado no se borra desde la aplicación (la base lo rechaza)" || fail "DELETE: $ERR"

echo; echo "Resultado: $OK ok, $KO con error"
[ "$KO" = "0" ]
