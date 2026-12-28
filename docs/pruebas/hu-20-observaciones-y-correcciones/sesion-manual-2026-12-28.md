# Prueba manual de la beta — 28/12/2026

Sesión de prueba del Ingeniero en Jefe sobre `https://maicon.nuestrocamino.cloud`
(commit desplegado `db4f5356`, build `assets/index-lPWPCE9Y.js`).

Origen: reporte del usuario final sobre la terna en Secretaría —
*"cuando cargo un edificio … debería poder asignar la terna. Pero lo que no me hace
la terna es poder elegir algunos de los usuarios ya cargados. Tengo que escribir
nuevamente el usuario. Ahí me perdí."*

**Estado: incompleta.** Se llegó hasta el paso 17 de 29. Sigue el 29/12.

---

## 1. Qué se verificó antes de probar

El selector de usuarios de la terna ya estaba implementado y desplegado:

- `apps/web/src/consorcios/CamposTerna.tsx:65` — `<select>` con el grupo
  «Usuarios del sistema» y «Otros nombres ya usados», en Alta de Consorcio
  (`FormularioConsorcio.tsx:503`) y en Asignación de Roles (`AsignacionRoles.tsx:109`).
- La vinculación es por nombre de usuario exacto o email, y la aplica la base con RLS
  (`apps/api/src/database/migrations.ts:298`, función `usuario_asignado_en_edificio`).
- Commit del selector: `4c03c8b8` (14/12, REQ-1797251132740).

Dos silencios encontrados en esa revisión, **corregidos en esta sesión** (PR #169,
commit `52929bcf`, promovido a `testing` en `db4f5356`):

1. Si fallaba `GET /api/consorcios/responsables`, el error se descartaba sin avisar:
   el desplegable quedaba con la sola opción «+ Persona nueva (escribir a mano)».
2. Si no había cuentas activas de ese rol, tampoco salía el aviso ámbar de
   «no coincide con un usuario» (estaba condicionado a `usuariosReales.length > 0`).

Ahora ambos casos muestran un cartel ámbar con `role="alert"` debajo del desplegable
(`avisoDirectorioVacio()` en `roles.ts`, cubierta por `roles.test.ts`, 30/30).

**Pendiente de decisión:** el aviso «este nombre no coincide con un usuario» sigue
dejando guardar. Bloquear el guardado es decisión de producto (hay nombres legítimos
sin cuenta, p. ej. una ECA todavía no dada de alta).

---

## 2. Pasos corridos y resultado

| # | Paso | Resultado |
|---|---|---|
| 0 | Entrar con Ctrl+Shift+R | OK |
| 1-3 | Recupero de contraseña de `secretaria`, `rt.calle`, `firmante`, `eca` | OK — se cambiaron todas las contraseñas |
| 4 | Entrar como `admin` | OK (ver observación 1) |
| 5-6 | Usuarios y permisos: usuarios y su detalle | OK (ver observación 2) |
| 7-9 | Alta de consorcio: nombre, dirección, máquina M1 | OK **con fricción** (ver observación 3) |
| 10-12 | Elegir la terna desde el desplegable | OK — **el reporte del usuario final queda resuelto** |
| 13 | Registrar consorcio y máquinas | OK |
| 14-15 | Terna persistida en «Asignación de Roles de Trabajo» | OK |
| 16 | `rt.calle` ve el edificio en su mapa | OK |
| 17 | `firmante` ve la máquina M1 | OK **con observación** (ver observación 4) |
| 18-29 | Portal ECA, carteles nuevos, flanco abierto, control en base, limpieza | **Pendiente** |

---

## 3. Observaciones del Ingeniero en Jefe

### Observación 1 — El «esperado» del paso 4 estaba mal redactado (del plan, no del producto)

> *"entré como admin, veo todo como admin no solo usuario y permisos. No entendí qué
> era eso de esperado «ves el menú con usuarios y permisos», veo eso y otras cosas más."*

Correcto, y el producto está bien: el Administrador ve **todas** las pantallas. Lo único
exclusivo suyo es «Usuarios y permisos» (`App.tsx:130`, y la API además lo exige). El plan
debió decir *"entre las opciones del menú aparece «Usuarios y permisos»"*. **No hay nada
que corregir en la app.**

### Observación 2 — Hay más usuarios que los cinco del documento de despliegue

> *"veo los usuarios y más usuarios, con el detalle correspondiente."*

Esperable: además de las cinco cuentas de `deploy/README.md` están las de los datos de
demo. **No hay nada que corregir.** A tener en cuenta al elegir en el desplegable: hay más
opciones que las cinco cuentas "oficiales".

### Observación 3 — Marcar el punto en el mapa no completa la dirección ni confirma nada (BUG de UX)

> *"desde la ventana de dirección (CABA) no hay un redireccionamiento al mapa, bajé
> directamente hasta el mapa, marqué un punto, se puso un punto rojo, pero no hay nada que
> marque que está registrado realmente, tampoco se completan las direcciones arriba […]
> cuando quise guardarlo, como yo no había escrito la dirección sino marcado el mapa, no me
> lo tomó como válido. Tuve que escribir la dirección, y en ese momento se ve que se acomodó
> el punto rojo del mapa a la dirección."*

Reproducido en el código. Son cuatro cosas distintas:

1. **Marcar el pin a mano sólo guarda coordenadas.** `FormularioConsorcio.tsx:385-388`
   (`onCambiarUbicacion` → `setUbicacion` + `setUbicacionManual(true)`). No hay
   geocodificación inversa: el campo «Dirección (CABA)» no se completa nunca desde el mapa.
2. **La validación exige la dirección escrita.** `FormularioConsorcio.tsx:112` →
   *"La dirección del edificio es obligatoria."* Por eso el alta se rechazó aun con el pin
   puesto. El pin es opcional; la dirección no.
3. **El pin manual se pisa solo.** `BuscadorUbicacionUsig` busca automáticamente 700 ms
   después de escribir (`DEBOUNCE_MS = 700`) y al encontrar la dirección reubica el pin
   (`FormularioConsorcio.tsx:375-379`, con `setUbicacionManual(false)`). Eso es "se acomodó
   el punto rojo". Hay una protección (`ubicacionManual`) para no pisar el pin manual, pero
   deja de aplicar en cuanto cambia el texto de la dirección.
4. **No hay confirmación al marcar a mano.** `BuscadorUbicacionUsig` tiene un estado
   `confirmada` que sólo se escribe en la búsqueda por dirección; marcar el pin a mano no
   produce ningún texto.

**Arreglo propuesto (a confirmar):** al marcar el pin a mano, mostrar una línea de
confirmación del tipo *"Punto fijado a mano (lat, lon). Falta escribir la dirección: es
obligatoria."* y, si el pin es manual, **no** reubicarlo automáticamente al escribir —
ofrecer un botón «Mover el pin a esta dirección» en lugar de hacerlo solo. La
geocodificación inversa (dirección desde el punto) es un cambio mayor: USIG tiene el
servicio, pero habría que sumarlo a la API.

### Observación 4 — «Auditoría Técnica» se abre en una ventana chica, se quiere a pantalla completa

> *"cuando entro como firmante veo la ventana «Auditoría Técnica — M1: Ascensor Principal»
> demasiado chica, quiero que esté a pantalla completa."*

El modal es `apps/web/src/firmante/ModalAuditoria.tsx:42`, y lo chico viene del CSS:
`apps/web/src/styles.css:428` → `.modal-container { max-width: 680px; max-height: 90vh }`
(`neo.css:1180` sólo le cambia colores).

**Dato que hace el cambio barato:** `.modal-container` la usa **únicamente**
`ModalAuditoria`, así que agrandarlo no afecta a ninguna otra pantalla.

**Arreglo propuesto (a confirmar):** pantalla completa en celular (donde hoy es más
molesto) y casi completa en escritorio — p. ej. `max-width: min(1200px, 96vw)` y
`max-height: 96vh`, o directamente `100vw/100vh` sin bordes si se quiere el modo
"pantalla completa" literal. Definir cuál de las dos antes de tocar.

---

## 4. Qué falta probar (29/12)

Pasos 18 a 29 del plan:

- **18** — Portal ECA: el edificio en la flota de la empresa, mes corriente.
- **19** — Si algún rol no ve su edificio, contrastar con la base antes de concluir.
- **20-21** — Cartel nuevo con el catálogo caído: F12 → Network → filtro `responsables`
  → clic derecho → «Block request URL» → recargar. Debe salir el ámbar; al desbloquear,
  desaparecer.
- **22-23** — Cartel nuevo sin cuentas activas del rol:
  `UPDATE usuarios SET activo = false WHERE usuario = 'firmante';` → recargar → revertir
  con `activo = true`. (No hay botón de activar/desactivar en la UI: va por base.)
- **24-26** — El flanco abierto: cargar `ZZ PRUEBA MANO` tipeando el RT a mano, confirmar
  que avisa pero guarda, y que `rt.calle` **no** ve ese edificio.
- **27-28** — Control en base del vínculo de cada terna (consulta en el plan; un `0` en
  `rt_ok`/`firmante_ok`/`eca_ok` marca un responsable que hoy no ve su edificio).
- **29** — Limpieza: `DELETE FROM consorcios WHERE nombre LIKE 'ZZ PRUEBA%';`

## 5. Acciones que salen de esta sesión

| Qué | Tipo | Estado |
|---|---|---|
| Avisar cuando el desplegable de la terna queda vacío | Corrección | **Hecho** — PR #169, en la beta |
| Confirmación y no-pisado del pin marcado a mano (obs. 3) | Corrección UX | A confirmar alcance |
| «Auditoría Técnica» a pantalla completa (obs. 4) | Corrección UX | A confirmar alcance |
| ¿Bloquear el guardado de una terna sin vincular? | Decisión de producto | Pendiente |
| Empty states que distingan "sin trabajo" de "mal vinculado" | Mejora | Pendiente |
