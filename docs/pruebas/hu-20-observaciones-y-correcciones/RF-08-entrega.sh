#!/usr/bin/env bash
# HU-20 / RF-08 — Los mapas cubren toda la provincia de Buenos Aires, en línea y sin señal.
#
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-entrega.sh
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-entrega.sh --sin-navegador
#   bash docs/pruebas/hu-20-observaciones-y-correcciones/RF-08-entrega.sh --carga 5   # además, abre el mapa 5 veces y mide
#
# Antes: npm run mapa:provincia (deja los mapas en apps/web/public/mapa/archivos/). Para el recorrido en el navegador hacen falta,
# además, docker, la API levantada (BASE_URL, por defecto http://127.0.0.1:3050) y la web compilada y servida (WEB_URL, por
# defecto https://localhost:4173: npm run build -w apps/web && npm run preview -w apps/web). DB_CONTAINER es el de la base
# (mant-asc-db). Carga los datos de demo de HU-04 RF-02 y los borra al terminar; si ya estaban, los deja y borra solo el
# edificio que creó el recorrido. El criterio 7 (cuadros por segundo en un Android de gama baja) NO se comprueba acá.

set -u
NAVEGADOR=1
CARGA=0
while [ $# -gt 0 ]; do
  case "$1" in
    --sin-navegador) NAVEGADOR=0 ;;
    --carga) CARGA="${2:-0}"; shift ;;
  esac
  shift
done

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../../.." && pwd)"
WEB="$RAIZ/apps/web"
MAPAS="$WEB/public/mapa/archivos"
WEB_URL="${WEB_URL:-https://localhost:4173}"
export BASE_URL="${BASE_URL:-http://127.0.0.1:3050}"
export DB_CONTAINER="${DB_CONTAINER:-mant-asc-db}"
DEMO="$RAIZ/docs/pruebas/hu-04-hu-04-semaforo-de-control-mens/RF-02-datos-demo.sh"
TMP="$(mktemp -d)"
SEMBRE=""
OK=0; KO=0
pass() { echo "  ✅ $1"; OK=$((OK+1)); }
fail() { echo "  ❌ $1"; KO=$((KO+1)); }
sql() { docker exec "$DB_CONTAINER" psql -U ascensores -d "${DB_NAME:-ascensores}" -tAc "$1" 2>/dev/null; }

limpiar() {
  if [ -n "$SEMBRE" ]; then
    bash "$DEMO" --limpiar > "$TMP/limpiar.log" 2>&1
    echo "  datos de demo borrados: $(grep '^quedan' "$TMP/limpiar.log")"
  elif [ "$NAVEGADOR" = "1" ]; then
    sql "delete from consorcios where nombre like 'DEMO RF08 %'" >/dev/null
    echo "  los datos de demo ya estaban: se borró solo el edificio del recorrido (reiniciar la API si quedó en la vista de firma)"
  fi
  rm -rf "$TMP"
}
trap limpiar EXIT

echo "== HU-20 / RF-08 (los mapas de toda la provincia de Buenos Aires)"

echo "1. Las pruebas del mapa y de la pantalla «Mapa sin conexión»"
if (cd "$WEB" && npx vitest run src/mapa src/ui/navegacion.test.ts > "$TMP/vitest.log" 2>&1); then
  pass "$(sed 's/\x1b\[[0-9;]*m//g' "$TMP/vitest.log" | grep -E '^ +Tests ' | sed 's/^ *//')"
else
  fail "fallan pruebas: $(tail -8 "$TMP/vitest.log")"
fi

echo "2. Los dos archivos del mapa (criterio 5)"
if [ -f "$MAPAS/provincia-ba.pmtiles" ] && [ -f "$MAPAS/sin-senal.pmtiles" ]; then
  if (cd "$MAPAS" && node -e '
    const fs = require("fs");
    for (const [f, tope] of [["provincia-ba.pmtiles", 300], ["sin-senal.pmtiles", 60]]) {
      const h = Buffer.alloc(127); const d = fs.openSync(f, "r"); fs.readSync(d, h, 0, 127, 0); fs.closeSync(d);
      const g = (o) => h.readInt32LE(o) / 1e7; const mib = fs.statSync(f).size / 1048576;
      const caja = [g(102), g(106), g(110), g(114)].join(",");
      console.log(`${f}: ${mib.toFixed(1)} MiB, zoom ${h[100]}-${h[101]}, recuadro ${caja}`);
      if (h.toString("latin1", 0, 7) !== "PMTiles" || mib > tope || caja !== "-63.4,-41.1,-56.6,-33.2" || h[101] !== 15) process.exit(1);
    }') > "$TMP/archivos.log" 2>&1; then
    pass "los dos cubren la provincia y entran en su tope:"; sed 's/^/     /' "$TMP/archivos.log"
  else
    fail "un archivo no es el esperado: $(cat "$TMP/archivos.log")"
  fi
else
  fail "faltan los archivos en apps/web/public/mapa/archivos/: npm run mapa:provincia"
fi

echo "3. Textos y documentos (criterio 8)"
if grep -rnE "Mapa( base)? de CABA|Mapa de edificios en CABA" "$WEB/src" --include=*.tsx --include=*.ts --exclude=*.test.ts > "$TMP/caba.log"; then
  fail "todavía dice «Mapa de CABA»: $(head -3 "$TMP/caba.log")"
else
  pass "ninguna pantalla de la app dice «Mapa de CABA» ni «Mapa base de CABA»"
fi
for doc in README.md docs/manual/MANUAL-DE-USO.md docs/manual/manual-interactivo.html docs/android/INSTALAR-Y-PROBAR-EN-ANDROID.md; do
  if grep -qi "provincia de Buenos Aires" "$RAIZ/$doc" && ! grep -qiE "el mapa de CABA|mapa de calles de CABA|descarga única del mapa de CABA" "$RAIZ/$doc"; then
    pass "$doc habla de la provincia"
  else
    fail "$doc no habla de la provincia o sigue diciendo «el mapa de CABA»"
  fi
done

if [ "$NAVEGADOR" = "1" ]; then
  echo "4. Recorrido en el navegador, criterio por criterio (unos 15 minutos)"
  if ! curl -sk -o /dev/null --max-time 10 "$WEB_URL" || ! curl -s -o /dev/null --max-time 10 "$BASE_URL/api/health"; then
    fail "no hay web en $WEB_URL o API en $BASE_URL: levantalas o corré con --sin-navegador"
  else
    if [ "$(sql "select count(*) from consorcios where nombre like 'DEMO %'")" = "0" ]; then
      SEMBRE=1
    fi
    if ! bash "$DEMO" > "$TMP/demo.log" 2>&1; then
      fail "no se pudieron cargar los datos de demo: $(tail -3 "$TMP/demo.log")"
    else
      mkdir -p "$TMP/capturas"
      CARGA="$CARGA" WEB_URL="$WEB_URL" node "$AQUI/RF-08-navegador.cjs" "$TMP/capturas" > "$TMP/nav.log" 2>&1; COD=$?
      sed 's/^/     /' "$TMP/nav.log"
      BIEN="$(grep -c '^OK ' "$TMP/nav.log")"; MAL="$(grep -cE '^(FALLA|ERROR)' "$TMP/nav.log")"
      if [ "$COD" = 0 ] && [ "$MAL" = 0 ] && [ "$BIEN" -ge 39 ]; then pass "$BIEN comprobaciones bien, 0 mal"; else fail "código $COD: $BIEN bien, $MAL mal"; fi
    fi
  fi
else
  echo "4. Recorrido en el navegador: OMITIDO a pedido (--sin-navegador); no cuenta como ok"
fi

echo
echo "Resultado: $OK ok, $KO con error"
[ "$KO" -eq 0 ]
