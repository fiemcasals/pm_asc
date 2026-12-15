#!/usr/bin/env bash
# HU-20 / RNF-02 — Generar los dos archivos del mapa: la provincia en línea y el paquete sin señal.
#
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh --carga 3   # además, genera los archivos 3 veces y mide
#   PMTILES_BIN=/ruta/a/pmtiles bash docs/pruebas/hu-20-observaciones-y-correcciones/RNF-02-entrega.sh
#
# Necesita Internet, el programa pmtiles 1.31.2 (en el PATH o en PMTILES_BIN) y `npm ci` hecho. Tarda ~1 minuto: baja unos 320 MB.
# Los archivos se generan en la carpeta por defecto (apps/web/public/mapa/archivos/, que git ignora). Si ya estaban ahí, NO se pisan: se
# comprueban los que hay. Lo que el script crea, lo borra al terminar; lo que ya existía, lo deja como estaba.

set -u
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../../.." && pwd)"
CARPETA="$RAIZ/apps/web/public/mapa/archivos"
PMTILES="${PMTILES_BIN:-pmtiles}"
CARGA=0
if [ "${1:-}" = "--carga" ]; then CARGA="${2:-0}"; fi
TMP="$(mktemp -d)"
CREO_CARPETA=""; CREO_ARCHIVOS=""
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
npmr() { (cd "$RAIZ" && npm run --silent mapa:provincia -- --pmtiles "$PMTILES" "$@"); }

limpiar() {
  if [ -n "$CREO_ARCHIVOS" ]; then rm -f "$CARPETA/provincia-ba.pmtiles" "$CARPETA/sin-senal.pmtiles" "$CARPETA/LEEME.txt"; fi
  if [ -n "$CREO_CARPETA" ]; then rmdir "$CARPETA" 2>/dev/null; fi
  rm -f "$TMP"/*.txt "$TMP"/*.js "$TMP"/*/provincia-ba.pmtiles "$TMP"/*/sin-senal.pmtiles "$TMP"/*/LEEME.txt 2>/dev/null
  rmdir "$TMP"/* "$TMP" 2>/dev/null
}
trap limpiar EXIT

echo "== HU-20 / RNF-02 (pmtiles: $PMTILES)"

echo "1. Las pruebas del script (sin red: el CLI y Protomaps están simulados)"
SALIDA_PRUEBAS="$(cd "$RAIZ" && npm run --silent test:scripts 2>&1)"
PASARON="$(echo "$SALIDA_PRUEBAS" | sed -nE 's/^ℹ pass ([0-9]+).*/\1/p')"; FALLARON="$(echo "$SALIDA_PRUEBAS" | sed -nE 's/^ℹ fail ([0-9]+).*/\1/p')"
if [ "${FALLARON:-x}" = "0" ] && [ "${PASARON:-0}" -ge 30 ]; then pass "$PASARON pruebas, 0 fallan"; else fail "pasaron ${PASARON:-?}, fallaron ${FALLARON:-?}"; echo "$SALIDA_PRUEBAS" | tail -15; fi

echo "2. Criterio 5: los errores dicen qué hacer"
SAL="$(npmr --pmtiles /no/existe/pmtiles --salida "$TMP/e1" 2>&1)"; COD=$?
if [ "$COD" = 1 ] && echo "$SAL" | grep -q "No encuentro el programa pmtiles" && echo "$SAL" | grep -q -- "--pmtiles"; then pass "sin el CLI: código 1 y explica dónde bajarlo y cómo indicarlo (--pmtiles / PMTILES_BIN)"; else fail "sin el CLI → código $COD: $(echo "$SAL" | tail -2)"; fi
SAL="$(npmr --build 20200101 --salida "$TMP/e2" 2>&1)"; COD=$?
if [ "$COD" = 1 ] && echo "$SAL" | grep -q "20200101 ya no existe" && echo "$SAL" | grep -q -- "--build AAAAMMDD"; then pass "compilación que ya no existe: código 1 y sugiere usar la última o elegir otra con --build"; else fail "compilación inexistente → código $COD: $(echo "$SAL" | tail -2)"; fi
SAL="$(MAPA_PROTOMAPS_ORIGEN=http://127.0.0.1:9 npmr --build 20261214 --salida "$TMP/e3" 2>&1)"; COD=$?
if [ "$COD" = 1 ] && echo "$SAL" | grep -q "No hay conexión" && echo "$SAL" | grep -q "volvé a correr el mismo comando"; then pass "sin conexión (origen inalcanzable): código 1 y pide revisar la conexión"; else fail "sin red → código $COD: $(echo "$SAL" | tail -2)"; fi
npmr --build abc --salida "$TMP/e4" >/dev/null 2>&1; COD=$?
[ "$COD" = 2 ] && pass "un argumento inválido sale con código 2" || fail "--build abc → código $COD"
[ -z "$(ls -A "$TMP" 2>/dev/null)" ] && pass "ninguno de los cuatro errores dejó archivos" || fail "quedaron restos: $(ls -A "$TMP")"

echo "3. Criterios 1 a 4 y 7: un solo comando genera los dos archivos y el LEEME (carpeta por defecto)"
if [ -f "$CARPETA/provincia-ba.pmtiles" ] && [ -f "$CARPETA/sin-senal.pmtiles" ]; then
  echo "  (ya estaban generados en $CARPETA: se comprueban esos, no se pisan)"
else
  [ -d "$CARPETA" ] || CREO_CARPETA=1
  INICIO=$(date +%s)
  SAL="$(npmr 2>&1)"; COD=$?
  FIN=$(date +%s)
  CREO_ARCHIVOS=1
  if [ "$COD" = 0 ]; then pass "npm run mapa:provincia terminó bien en $((FIN-INICIO)) s"; else fail "npm run mapa:provincia → código $COD"; echo "$SAL" | tail -20; fi
  echo "$SAL" | grep -E "^  (✓|✗)" | sed 's/^/    /'
  MALAS="$(echo "$SAL" | grep -c '^  ✗')"; BUENAS="$(echo "$SAL" | grep -c '^  ✓')"
  [ "$MALAS" = 0 ] && [ "$BUENAS" -ge 13 ] && pass "las verificaciones del propio script: $BUENAS bien, $MALAS mal" || fail "verificaciones del script: $BUENAS bien, $MALAS mal"
fi
for f in provincia-ba.pmtiles sin-senal.pmtiles LEEME.txt; do [ -s "$CARPETA/$f" ] && pass "existe $f" || fail "falta $f"; done
LEEME="$(cat "$CARPETA/LEEME.txt" 2>/dev/null)"
echo "$LEEME" | grep -qE "Compilación de Protomaps usada: [0-9]{8} \([0-9]{2}/[0-9]{2}/[0-9]{4}\)" && echo "$LEEME" | grep -q "ODbL" && echo "$LEEME" | grep -q "OpenStreetMap" \
  && pass "el LEEME dice la compilación usada y la licencia ODbL de OpenStreetMap" || fail "el LEEME no trae la compilación o la atribución"
medir() { node -e '
  const { execFileSync } = require("node:child_process"); const { statSync } = require("node:fs");
  const [cli, archivo] = process.argv.slice(1);
  const h = JSON.parse(execFileSync(cli, ["show", archivo, "--header-json"]).toString());
  console.log([h.minzoom, h.maxzoom, h.bounds.join(","), (statSync(archivo).size / 1048576).toFixed(1)].join(" "))' "$PMTILES" "$1" 2>/dev/null; }
read -r Z0 Z1 BND MIB <<< "$(medir "$CARPETA/provincia-ba.pmtiles")"
[ "${Z0:-x}" = 0 ] && [ "${Z1:-x}" = 15 ] && [ "${BND:-x}" = "-63.4,-41.1,-56.6,-33.2" ] && pass "provincia-ba.pmtiles: zoom 0 a 15 y el recuadro de la provincia (-63.4,-41.1,-56.6,-33.2)" || fail "provincia-ba.pmtiles: zoom ${Z0:-?} a ${Z1:-?}, recuadro ${BND:-?}"
node -e 'process.exit(Number(process.argv[1]) < 300 ? 0 : 1)' "${MIB:-999}" && pass "provincia-ba.pmtiles pesa $MIB MiB (menos de 300)" || fail "provincia-ba.pmtiles pesa ${MIB:-?} MiB (tiene que ser menos de 300)"
read -r _ _ _ MIB2 <<< "$(medir "$CARPETA/sin-senal.pmtiles")"
node -e 'process.exit(Number(process.argv[1]) <= 60 ? 0 : 1)' "${MIB2:-999}" && pass "sin-senal.pmtiles pesa $MIB2 MiB (60 o menos, el mismo cálculo que la app)" || fail "sin-senal.pmtiles pesa ${MIB2:-?} MiB (tiene que ser 60 o menos)"

echo "4. Criterio 6: los archivos generados nunca entran a git"
(cd "$RAIZ" && git check-ignore -q "apps/web/public/mapa/archivos/provincia-ba.pmtiles") && pass "git ignora la carpeta de salida" || fail "git no ignora apps/web/public/mapa/archivos/"
[ -z "$(cd "$RAIZ" && git status --porcelain -- apps/web/public/mapa)" ] && pass "git status no muestra nada nuevo en apps/web/public/mapa después de generar" || fail "git status muestra cambios en apps/web/public/mapa: $(cd "$RAIZ" && git status --porcelain -- apps/web/public/mapa | head -3)"
[ -z "$(cd "$RAIZ" && git ls-files apps/web/public/mapa/archivos)" ] && pass "ningún archivo de la carpeta está en git" || fail "hay archivos de la carpeta en git"
[ -f "$RAIZ/apps/web/public/mapa/caba.pmtiles" ] && [ -n "$(cd "$RAIZ" && git ls-files apps/web/public/mapa/caba.pmtiles)" ] && pass "caba.pmtiles sigue versionado: la regla no lo alcanza" || fail "caba.pmtiles dejó de estar en git"

echo "5. Criterio 7: el servidor de la web entrega la provincia por rangos (Vite sin HTTPS, en 127.0.0.1:8061; se cierra solo)"
cat > "$TMP/vite.js" <<'EOF'
const { pathToFileURL } = require('node:url');
(async () => {
  const raiz = process.argv[2];
  const { createServer } = await import(pathToFileURL(`${raiz}/node_modules/vite/dist/node/index.js`).href);
  const s = await createServer({ root: `${raiz}/apps/web`, configFile: false, logLevel: 'silent', server: { port: 8061, strictPort: true, host: '127.0.0.1' } });
  await s.listen();
  try {
    const r = await fetch('http://127.0.0.1:8061/mapa/archivos/provincia-ba.pmtiles', { headers: { Range: 'bytes=0-6' } });
    const comienzo = Buffer.from(await r.arrayBuffer()).toString('latin1');
    console.log(r.status, r.headers.get('content-range'), comienzo);
  } finally { await s.close(); }
  process.exit(0);
})().catch((e) => { console.log('error', e.message); process.exit(1); });
EOF
RESP="$(node "$TMP/vite.js" "$(cd "$RAIZ" && pwd -W 2>/dev/null || pwd)" 2>&1 | head -1)"
case "$RESP" in "206 bytes 0-6/"*" PMTiles") pass "responde 206 a un pedido con Range: «$RESP»";; *) fail "respuesta inesperada: «$RESP»";; esac

if [ "$CARGA" -gt 0 ] 2>/dev/null; then
  echo "6. Modo carga: generar los dos archivos $CARGA veces"
  FALLAS=0; MAS_LENTA=0; SUMA=0
  for i in $(seq 1 "$CARGA"); do
    mkdir -p "$TMP/c$i"; INICIO=$(date +%s)
    npmr --salida "$TMP/c$i" >/dev/null 2>&1 || FALLAS=$((FALLAS+1))
    T=$(( $(date +%s) - INICIO )); SUMA=$((SUMA+T)); [ "$T" -gt "$MAS_LENTA" ] && MAS_LENTA=$T
    echo "    corrida $i: $T s"
    rm -f "$TMP/c$i"/provincia-ba.pmtiles "$TMP/c$i"/sin-senal.pmtiles "$TMP/c$i"/LEEME.txt; rmdir "$TMP/c$i" 2>/dev/null
  done
  echo "    $CARGA corridas, $FALLAS fallaron, promedio $((SUMA/CARGA)) s, la más lenta $MAS_LENTA s"
  [ "$FALLAS" = 0 ] && pass "$CARGA corridas sin fallas" || fail "$FALLAS de $CARGA corridas fallaron"
fi

echo
echo "== Resultado: $OK bien, $KO mal"
[ "$KO" = 0 ]
