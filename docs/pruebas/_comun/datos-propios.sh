# shellcheck shell=bash
# Datos propios para los scripts de entrega de docs/pruebas (HU-08 RF-10).
#
# Contra la API en vivo con base, las máquinas de ejemplo (MAQ-CORRIENTES-…, MAQ-SANTAFE-…, MAQ-CALLAO-…) no existen: HU-08 RF-06 las retira.
# Un script que necesita equipos con un estado conocido (una visita «Recorrida», una «Advertencia», una ECA, un Firmante) los arma con esto,
# por la API y como lo haría la Secretaría y el RT, y los borra al terminar sin depender de que otro script haya corrido antes.
#
# Uso, desde un script de docs/pruebas/<historia>/:
#   . "$(dirname "${BASH_SOURCE[0]}")/../_comun/datos-propios.sh"
#   dp_iniciar "H05RF01"                         # entra como demo.admin; exige los datos de demo (RF-02-datos-demo.sh de HU-04)
#   dp_usuario "dp.h05rf01.rt" rt_calle            # usuarios temporales: siempre con el prefijo dp.<script>.
#   dp_edificio E1 "DP H05RF01 Callao 850" "Av. Callao 850, CABA" dp.h05rf01.rt dp.h05rf01.firmante "ECA DP Uno" M1 M2
#     → $E1_ID (consorcio) · $E1_M1, $E1_M2 (id de la máquina en la API: MAQ-<consorcio>-<máquina>) · $E1_M1_RAW (id en la tabla)
#   dp_informe "$TOKEN_RT" E1 "2026-11-04T10:30:00Z" M1 M2      # informe de visita con firma: las máquinas quedan «Recorrida»
#   dp_visita_fallida "$TOKEN_RT" E1                              # una visita fallida: las máquinas quedan «Advertencia»
#   …
#   trap dp_limpiar EXIT    (o llamarla desde la limpieza propia del script)
#
# Todo lo que crea lleva el prefijo DP en el nombre del edificio y dp.<prefijo> en los usuarios, y dp_limpiar lo borra: los edificios por
# la API (así la vista de firma, que vive en memoria, los saca en el momento) y lo que cuelga de ellos por SQL.

DP_BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"
DP_DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
DP_CLAVE="Demo-Clave-2026"
DP_TMP="$(mktemp -d)"
DP_EDIFICIOS=()
DP_USUARIOS=()
DP_ADMIN=""
DP_PREFIJO=""
DP_CODE=""

dp_sql() { docker exec "$DP_DB_CONTAINER" psql -U ascensores -d ascensores -tAc "$1" | tr -d '\r'; }
dp_json() { node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(eval(process.argv[2]))' "$1" "$2"; }

# dp_api <token> <metodo> <ruta> [cuerpo-json] → código en $DP_CODE, respuesta en $DP_TMP/r.json
dp_api() {
  if [ -n "${4:-}" ]; then
    printf '%s' "$4" > "$DP_TMP/b.json"
    DP_CODE="$(curl -s --max-time 30 -o "$DP_TMP/r.json" -w '%{http_code}' -X "$2" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' -d @"$DP_TMP/b.json" "$DP_BASE_URL$3")"
  else
    DP_CODE="$(curl -s --max-time 30 -o "$DP_TMP/r.json" -w '%{http_code}' -X "$2" -H "Authorization: Bearer $1" "$DP_BASE_URL$3")"
  fi
}

# dp_login <usuario> → token (vacío si no pudo)
dp_login() {
  printf '{"usuario":"%s","password":"%s"}' "$1" "$DP_CLAVE" > "$DP_TMP/l.json"
  curl -s --max-time 15 -o "$DP_TMP/lr.json" -X POST -H 'Content-Type: application/json' -d @"$DP_TMP/l.json" "$DP_BASE_URL/api/auth/login"
  local t; t="$(dp_json "$DP_TMP/lr.json" 'b.accessToken||""' 2>/dev/null)"
  [ "$t" = "undefined" ] && t=""
  printf '%s' "$t"
}

dp_falla() { echo "  ❌ $1" >&2; exit 2; }

# dp_iniciar <prefijo>: revisa que estén los datos de demo y entra como demo.admin (en $DP_ADMIN).
dp_iniciar() {
  DP_PREFIJO="$1"
  # Ingresar con un usuario que no existe suma intentos fallidos (5 bloquean la cuenta): primero se mira que estén.
  [ "$(dp_sql "select count(*) from usuarios where usuario in ('demo.admin','demo.secretaria')" 2>/dev/null)" = "2" ] \
    || dp_falla "faltan los datos de demo (o no hay docker): corré antes bash docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh"
  local repo; repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
  DP_HASH="$(cd "$repo" && node -e 'console.log(require("bcryptjs").hashSync(process.argv[1],4))' "$DP_CLAVE")"
  DP_ADMIN="$(dp_login demo.admin)"
  [ -n "$DP_ADMIN" ] || dp_falla "no pude ingresar como demo.admin en $DP_BASE_URL"
  # Restos de una corrida anterior que se cortó antes de limpiar.
  dp_limpiar_restos
}

# dp_usuario <usuario> <rol> [eca] [email]: crea (o recrea) un usuario temporal con la clave de demo. Tiene que empezar con "dp.".
dp_usuario() {
  case "$1" in dp.*) ;; *) dp_falla "dp_usuario: «$1» tiene que empezar con dp. (sólo se crean y se borran usuarios temporales)";; esac
  local eca="null" email="null"
  [ -n "${3:-}" ] && eca="'$3'"
  [ -n "${4:-}" ] && email="'$4'"
  dp_sql "delete from usuarios where lower(usuario)=lower('$1')" >/dev/null
  dp_sql "insert into usuarios (usuario, nombre, rol, password_hash, eca, email, telefono) values ('$1','$1','$2','$DP_HASH',$eca,$email,'11 0000-0000')" >/dev/null
  DP_USUARIOS+=("$1")
}

# dp_usuario_si_falta <usuario> <rol> [eca]: para los scripts que entran con un usuario de nombre fijo (demo.rt, gonza…) que los datos de
# demo no crean. Lo crea con la clave de demo sólo si no existe, y dp_limpiar borra sólo los que creó: una cuenta que ya estaba no se toca.
DP_CREADOS=()
dp_usuario_si_falta() {
  [ "$(dp_sql "select count(*) from usuarios where lower(usuario)=lower('$1')")" = "0" ] || return 0
  local eca="null"; [ -n "${3:-}" ] && eca="'$3'"
  dp_sql "insert into usuarios (usuario, nombre, rol, password_hash, eca, telefono, email) values ('$1','$1','$2','$DP_HASH',$eca,'11 0000-0000','$1@dp.test')" >/dev/null
  DP_CREADOS+=("$1")
}

# dp_edificio <VAR> <nombre> <direccion> <rt> <firmante> <eca> <ref>...: alta del edificio con sus máquinas y su terna, por la API.
dp_edificio() {
  local var="$1" nombre="$2" direccion="$3" rt="$4" firmante="$5" eca="$6"; shift 6
  case "$nombre" in "DP "*) ;; *) dp_falla "dp_edificio: el nombre «$nombre» tiene que empezar con «DP »";; esac
  # Cada máquina es <ref> o <ref>:<tipo> (traccion por defecto; p. ej. M2:hidraulico).
  local maqs; maqs="$(node -e 'console.log(JSON.stringify(process.argv.slice(1).map(r=>{const [ref,tipo]=r.split(":");return tipo?{referenciaAgc:ref,tipo}:{referenciaAgc:ref};})))' "$@")"
  set -- $(printf '%s\n' "$@" | cut -d: -f1)
  dp_api "$DP_ADMIN" POST /api/consorcios "$(node -e 'console.log(JSON.stringify({nombre:process.argv[1],direccion:process.argv[2],administracion:{nombre:"Admin DP",telefono:"11 0000-0000",email:"admin@dp.test"},maquinas:JSON.parse(process.argv[3])}))' "$nombre" "$direccion" "$maqs")"
  [ "$DP_CODE" = "201" ] || dp_falla "no pude crear el edificio «$nombre»: $DP_CODE $(head -c 300 "$DP_TMP/r.json")"
  local id; id="$(dp_json "$DP_TMP/r.json" 'b.id')"
  DP_EDIFICIOS+=("$id")
  local i=0 ref raw
  for ref in "$@"; do
    raw="$(dp_json "$DP_TMP/r.json" "b.maquinas[$i].id")"
    printf -v "${var}_${ref}_RAW" '%s' "$raw"
    printf -v "${var}_${ref}" '%s' "MAQ-$id-$raw"
    i=$((i + 1))
  done
  printf -v "${var}_ID" '%s' "$id"
  dp_api "$DP_ADMIN" PUT "/api/consorcios/$id/roles" "$(node -e 'const [rt,f,e]=process.argv.slice(1);console.log(JSON.stringify({rtCalle:{nombre:rt,telefono:"11 0000-0000",email:"rt@dp.test"},firmante:{nombre:f,telefono:"11 0000-0001",email:"f@dp.test"},eca:{nombre:e,telefono:"11 0000-0002",email:"e@dp.test"}}))' "$rt" "$firmante" "$eca")"
  [ "$DP_CODE" = "200" ] || dp_falla "no pude asignar la terna de «$nombre»: $DP_CODE $(head -c 300 "$DP_TMP/r.json")"
}

# dp_iniciar_sin_api <prefijo>: para los scripts que levantan su propia API y no usan los datos de demo. No entra a ninguna API: los
# edificios se crean con dp_edificio_sql antes de arrancarla (la API los carga al iniciar) y se borran por SQL.
dp_iniciar_sin_api() {
  DP_PREFIJO="$1"
  DP_ADMIN=""
  local repo; repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
  DP_HASH="$(cd "$repo" && node -e 'console.log(require("bcryptjs").hashSync(process.argv[1],4))' "$DP_CLAVE")"
  dp_limpiar_restos
}

# dp_edificio_sql <VAR> <nombre> <direccion> <rt> <firmante> <eca> <ref>...: como dp_edificio, pero directo en la base.
dp_edificio_sql() {
  local var="$1" nombre="$2" direccion="$3" rt="$4" firmante="$5" eca="$6"; shift 6
  case "$nombre" in "DP "*) ;; *) dp_falla "dp_edificio_sql: el nombre «$nombre» tiene que empezar con «DP »";; esac
  local id; id="$(dp_sql "insert into consorcios (nombre, direccion, eca_nombre, administracion_nombre, administracion_telefono, administracion_email) values ('$nombre','$direccion','$eca','Admin DP','11 0000-0000','admin@dp.test') returning id" | head -1)"
  [ -n "$id" ] || dp_falla "no pude crear el edificio «$nombre» en la base"
  DP_EDIFICIOS+=("$id")
  local ref raw
  for ref in "$@"; do
    raw="$(dp_sql "insert into maquinas (consorcio_id, referencia_agc, descripcion, tipo) values ('$id','$ref','$ref','traccion') returning id" | head -1)"
    printf -v "${var}_${ref}_RAW" '%s' "$raw"
    printf -v "${var}_${ref}" '%s' "MAQ-$id-$raw"
  done
  printf -v "${var}_ID" '%s' "$id"
  dp_sql "insert into roles_edificio (consorcio_id, rt_calle_nombre, rt_calle_telefono, rt_calle_email, firmante_nombre, firmante_telefono, firmante_email, eca_nombre, eca_telefono, eca_email)
          values ('$id','$rt','11 0000-0000','rt@dp.test','$firmante','11 0000-0001','f@dp.test','$eca','11 0000-0002','e@dp.test')" >/dev/null \
    || dp_falla "no pude asignar la terna de «$nombre» en la base"
}

# dp_informe <token-rt> <VAR> <fecha-iso> <ref>...: el RT del edificio cierra el informe de la visita, firmado por el encargado. Las
# máquinas nombradas quedan «Recorrida» con fecha <fecha-iso>, inspector = el RT, y fotos de frente y cables.
dp_informe() {
  local token="$1" var="$2" fecha="$3"; shift 3
  local id_var="${var}_ID"; local cid="${!id_var}"
  local equipos="" ref raw_var
  for ref in "$@"; do raw_var="${var}_${ref}_RAW"; equipos="$equipos ${!raw_var}:$ref"; done
  dp_api "$token" POST /api/informes-visita "$(node -e '
    const [cid, fecha, ...eqs] = process.argv.slice(1);
    const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgGAWjgAIAAAUAAXlFbpoAAAAASUVORK5CYII=";
    const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD";
    const trazo = Array.from({ length: 12 }, (_, i) => [10 + i * 5, 40 + (i % 3) * 8]);
    const equipos = eqs.filter(Boolean).map((e) => { const [maquinaId, referenciaAgc] = e.split(":"); return { maquinaId, referenciaAgc, tipo: "traccion", estadoEquipo: "en_uso", respuestas: { sala_maquinas: { entorno_iluminacion: "normal" } }, observaciones: {}, fotos: { "obligatoria:frente": { dataUrl: JPG }, "obligatoria:cables": { dataUrl: JPG } } }; });
    console.log(JSON.stringify({ consorcioId: cid, horaDispositivo: fecha, equipos, firma: { nombre: "Carlos", apellido: "Rodriguez", caracter: "Encargado", dni: "12345678", imagen: PNG, trazos: [trazo] } }));
  ' "$cid" "$fecha" $equipos)"
  [ "$DP_CODE" = "201" ] || dp_falla "no pude cargar el informe de visita de $var: $DP_CODE $(head -c 300 "$DP_TMP/r.json")"
}

# dp_visita_fallida <token-rt> <VAR>: el RT registra una visita fallida en el edificio (encargado ausente): sus máquinas quedan «Advertencia».
dp_visita_fallida() {
  local id_var="${2}_ID"
  dp_api "$1" POST /api/visitas-fallidas "{\"consorcioId\":\"${!id_var}\",\"causa\":\"Encargado o responsable ausente\",\"horaDispositivo\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"fotoFrenteUrl\":\"https://dp.test/frente.jpg\",\"gps\":{\"latitud\":-34.6,\"longitud\":-58.4}}"
  [ "$DP_CODE" = "201" ] || dp_falla "no pude registrar la visita fallida de $2: $DP_CODE $(head -c 300 "$DP_TMP/r.json")"
}

# Borra todo lo que cuelga de un edificio: por la API el edificio (la vista de firma lo saca en el momento) y por SQL lo que guarda su
# id o el de sus máquinas como texto, sin borrado en cascada.
dp_borrar_edificio() {
  local id="$1"
  [ -n "$DP_ADMIN" ] && curl -s --max-time 15 -o /dev/null -X DELETE -H "Authorization: Bearer $DP_ADMIN" "$DP_BASE_URL/api/consorcios/$id"
  dp_sql "
    select set_config('app.rol_actual','administrador',false);
    delete from avisos_falla where alerta_id in (select id from informes_falla where maquina_id like '%$id%');
    delete from whatsapp_envios where alerta_id in (select id from informes_falla where maquina_id like '%$id%');
    delete from alertas_avisos where alerta_id in (select id from informes_falla where maquina_id like '%$id%');
    delete from acuses_recibo_legal where maquina_id like '%$id%';
    delete from informes_falla where maquina_id like '%$id%';
    delete from reportes_parada where maquina_id like '%$id%';
    delete from firma_visitas where maquina_id like '%$id%';
    delete from firma_avisos_plazo where maquina_id like '%$id%';
    delete from remitos_eca where maquina_id like '%$id%';
    delete from reclamos_admin where maquina_id like '%$id%';
    delete from recargos_anulados where consorcio_id::text = '$id';
    delete from inspecciones_checklist where consorcio_id = '$id';
    delete from visitas_fallidas where consorcio_id = '$id';
    delete from desbloqueos_edificio where consorcio_id = '$id';
    delete from consorcios where id::text = '$id';" >/dev/null 2>&1
}

# Restos de corridas anteriores de este mismo script (edificios «DP <prefijo>…» y usuarios dp.<prefijo>.…).
dp_limpiar_restos() {
  local p; p="$(printf '%s' "$DP_PREFIJO" | tr '[:upper:]' '[:lower:]')"
  local id
  for id in $(dp_sql "select id from consorcios where nombre like 'DP $DP_PREFIJO %'"); do dp_borrar_edificio "$id"; done
  dp_sql "delete from chat_mensajes where emisor_id in (select id from usuarios where usuario like 'dp.$p.%') or destinatario_id in (select id from usuarios where usuario like 'dp.$p.%'); delete from usuarios where usuario like 'dp.$p.%'" >/dev/null 2>&1
}

dp_limpiar() {
  local id
  for id in "${DP_EDIFICIOS[@]}"; do dp_borrar_edificio "$id"; done
  DP_EDIFICIOS=()
  local u
  for u in "${DP_CREADOS[@]}"; do
    dp_sql "delete from chat_mensajes where emisor_id in (select id from usuarios where usuario='$u') or destinatario_id in (select id from usuarios where usuario='$u'); delete from intentos_login where usuario='$u'; delete from usuarios where usuario='$u'" >/dev/null 2>&1
  done
  DP_CREADOS=()
  dp_limpiar_restos
  rm -rf "$DP_TMP"
}
