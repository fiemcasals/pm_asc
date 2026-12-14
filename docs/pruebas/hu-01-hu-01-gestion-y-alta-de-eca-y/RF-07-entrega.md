# Entrega HU-01 RF-07: Ubicación automática en el mapa de CABA con USIG (Alta, Edición e Importador Excel AGC)

**Fecha:** 01/12/2026  
**Historia:** HU-01 — Gestión y Alta de ECA y Consorcios  
**Requerimiento:** RF-07 — Geocodificación automática de direcciones de CABA con el servicio oficial USIG (GCBA)

---

## Qué se implementó

1. **Servicio de geocodificación USIG en la API (`GeocodificadorUsigService`):**
   - Consulta el Normalizador oficial y gratuito del Gobierno de la Ciudad de Buenos Aires (`https://servicios.usig.buenosaires.gob.ar/normalizar/?geocodificar=true`).
   - Prioriza y filtra estrictamente direcciones de **CABA** con coordenadas válidas dentro de la jurisdicción.
   - Timeout de 5 s y degradación segura: nunca devuelve 500 ni bloquea la operación si USIG no responde (devuelve `estado: "no_disponible"`).
   - Ruta protegida `GET /api/consorcios/geocodificar?direccion=...` habilitada únicamente para **Secretaría** y **Administrador** (`401` sin sesión, `403` para RT/ECA, `400` con dirección inválida).

2. **Alta y Edición manual de consorcios (`BuscadorUbicacionUsig`, `FormularioConsorcio`, `FichaConsorcio`, `MapaEdificios`):**
   - Al escribir una dirección con calle y altura en el alta (o en edición cuando el edificio no tiene coordenadas), ubica el pin automáticamente en la altura real y centra el mapa.
   - Si hay varias direcciones posibles (ej. `San Martin 500`), muestra sugerencias clickeables para elegir la correcta.
   - Incluye botón explícito **«📍 Ubicar dirección en el mapa»**.
   - Si la Secretaría arrastra o coloca el pin manualmente, se respeta su ajuste y no se sobrescribe.

3. **Importador Excel AGC (`ImportadorAgcService`, `ImportadorExcelAgc`):**
   - Las filas del Excel que no traen columnas de latitud/longitud se geocodifican automáticamente con USIG.
   - Usa caché por dirección dentro de cada importación (si un edificio tiene varias máquinas, consulta USIG una sola vez).
   - Si USIG no responde 2 veces seguidas, corta las consultas externas y completa la importación sin bloquearla.
   - Informa en la respuesta y en el resumen visual cuántas ubicaciones se geocodificaron automáticamente (`ubicacionesGeocodificadas`).

4. **Compatibilidad total con el modo sin conexión del celular del RT:**
   - Las coordenadas obtenidas por USIG se guardan en PostgreSQL/PostGIS junto al consorcio.
   - El celular del RT de Calle nunca consulta USIG: descarga sus edificios y el mapa de CABA de la aplicación y sigue funcionando 100 % sin señal.

---

## Evidencia de pruebas

### 1. Pruebas automatizadas
- **Backend unitarias (`apps/api/test/geocodificador-usig.spec.ts`):** 6/6 en verde (normalización CABA, filtrado fuera de CABA, `sin_resultados`, error HTTP/red).
- **Backend e2e (`apps/api/test/consorcios-geocodificacion.e2e-spec.ts`):** 7/7 en verde (validación 400, coincidencia exacta, múltiples sugerencias, degradación 200 `no_disponible`, control de roles 401/403/200, caché y degradación en `POST /api/consorcios/importar-agc`).
- **Frontend (`apps/web/src/consorcios/geocodificacion.test.ts`):** 4/4 en verde.
- **Suite completa (`npm run verify`):** `typecheck` 0 errores · API **121/121 suites (1811/1811 tests)** · Web **54/54 archivos (1079/1079 tests)**.

### 2. Verificación en vivo contra USIG (GCBA) y Chrome (Playwright)
- `GET /api/consorcios/geocodificar?direccion=Av.%20Callao%20450` → `200`, `CALLAO AV. 450, CABA`, `(-34.603798, -58.392439)`.
- `POST /api/consorcios/importar-agc` (Excel de 2 máquinas en `Av. Callao 450` sin lat/lon) → `200`, `creadas: 2`, `ubicacionesGeocodificadas: 1`, coordenadas persistidas en PostgreSQL/PostGIS y edificio temporal limpiado.
- En Chrome: al escribir `Av. Callao 450`, el pin aparece automáticamente centrado en la cuadra exacta; al escribir `San Martin 500`, muestra las 2 sugerencias clickeables.

![Alta automática de consorcio ubicando el pin en Av. Callao 450](imagenes/RF-07-paso-1-alta-automatica.png)

![Sugerencias múltiples para una dirección ambigua en CABA](imagenes/RF-07-paso-2-sugerencias.png)

---

## Cómo volver a probar

```bash
# 1. Suite automatizada completa
npm run verify

# 2. Prueba contra la API en vivo (requiere PostgreSQL, API corriendo y datos de demo)
bash docs/pruebas/hu-01-hu-01-gestion-y-alta-de-eca-y/RF-07-entrega.sh
```
