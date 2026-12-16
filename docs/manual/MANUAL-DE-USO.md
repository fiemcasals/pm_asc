# Manual de uso de mant_asc — Guía práctica para el Ingeniero en Jefe y su equipo

> **Última actualización:** 15/12/2026

Este manual explica, en palabras simples y sin tecnicismos, **cómo usar todas las funciones de `mant_asc`** para organizar y controlar el trabajo diario de mantenimiento e inspecciones de ascensores en CABA: desde la coordinación de los **RT de Calle** hasta el control de **fallas críticas**, la **auditoría de fotos** y la **certificación ante la AGC**.

> 💡 **Otros formatos disponibles en esta misma carpeta:**
> - **Guía interactiva para navegador:** abrí **[manual-interactivo.html](manual-interactivo.html)** con doble clic en Chrome o Edge (tiene buscador en vivo, filtro por puesto de trabajo, zoom en cada captura y lista tildable para recorrer la aplicación).
> - **Versión PDF lista para imprimir o enviar:** **[MANUAL-DE-USO.pdf](MANUAL-DE-USO.pdf)** (formato A4 con índice clickeable, todas las capturas y páginas numeradas).

> 🎯 **Cómo mirar las imágenes:** cada pantalla muestra la aplicación real funcionando. El botón o sector clave que tenés que mirar está **rodeado con un borde magenta (rosa fuerte)**. Los edificios con el nombre «DEMO» son ejemplos de práctica; en el uso diario vas a ver tus propios consorcios y personal.

---

## Elegí tu función y saltá directo a tu guía

| Puesto / Función | Qué resolvés todos los días | Ir directo |
|---|---|---|
| 🏢 **Secretaría / Coordinación** | Cargar edificios y ascensores, asignar responsables, controlar el Semáforo, reasignar técnicos, aprobar avisos de fallas críticas y monitorear cada visita | [Sección 4 · Secretaría](#4-gestión-y-monitoreo-desde-secretaría) |
| 📱 **RT de Calle (en el celular)** | Ver tus edificios abiertos en el mapa (incluso sin señal), confirmar llegada, registrar visitas fallidas, completar el checklist con fotos obligatorias y chatear | [Sección 5 · RT en el celular](#5-trabajo-del-rt-de-calle-desde-el-celular) · [Sección 6 · Inspección](#6-inspección-técnica-checklist-y-fotos-obligatorias) |
| ✍️ **Firmante AGC (RT Legal)** | Revisar informes, verificar fotos obligatorias y firma del encargado, autorizar o rechazar la firma AGC y recibir avisos urgentes por Chat | [Sección 7 · Portal Firmante](#7-portal-firmante-rt-legal) |
| 🛠️ **ECA (Conservadora)** | Ver el avance mensual de su flota, recibir alertas de equipos fuera de servicio con foto, descargar remito con constancia legal y chatear en privado | [Sección 8 · Portal ECA](#8-portal-eca-empresas-conservadoras) |
| 💬 **Todo el equipo (Chat)** | Comunicarse en vivo entre oficina, técnicos, firmantes y conservadoras con etiquetas de edificio, fotos livianas y avisos automáticos | [Sección 9 · Chat Operativo](#9-chat-operativo) |
| 🔐 **Administrador** | Dar de alta cuentas nuevas, asignar permisos y cerrar sesiones si se pierde un celular | [Sección 11 · Usuarios y permisos](#11-administración-de-usuarios-y-permisos) |

---

## Índice

1. [Qué resuelve mant_asc en el trabajo diario](#1-qué-resuelve-mant_asc-en-el-trabajo-diario)
2. [Antes de empezar](#2-antes-de-empezar)
3. [Ingresar, recuperar clave, buscador rápido, tema y salir](#3-ingresar-recuperar-clave-buscador-rápido-tema-y-salir)
4. [Gestión y monitoreo desde Secretaría](#4-gestión-y-monitoreo-desde-secretaría)
5. [Trabajo del RT de Calle (desde el celular)](#5-trabajo-del-rt-de-calle-desde-el-celular)
6. [Inspección Técnica (Checklist y fotos obligatorias)](#6-inspección-técnica-checklist-y-fotos-obligatorias)
7. [Portal Firmante (RT Legal)](#7-portal-firmante-rt-legal)
8. [Portal ECA (Empresas Conservadoras)](#8-portal-eca-empresas-conservadoras)
9. [Chat Operativo](#9-chat-operativo)
10. [Mapa sin conexión (para trabajar sin señal)](#10-mapa-sin-conexión-para-trabajar-sin-señal)
11. [Administración de usuarios y permisos](#11-administración-de-usuarios-y-permisos)
12. [Canales de aviso (Chat interno, correo electrónico y WhatsApp)](#12-canales-de-aviso-chat-interno-correo-electrónico-y-whatsapp)
13. [Problemas comunes](#13-problemas-comunes)
14. [Glosario simple](#14-glosario-simple)
15. [Notas importantes de funcionamiento](#15-notas-importantes-de-funcionamiento)

---

## 1. Qué resuelve mant_asc en el trabajo diario

En CABA los ascensores de cada edificio se inspeccionan todos los meses. En ese circuito participan la empresa conservadora (**ECA**), el técnico que recorre los edificios (**RT de Calle**), la oficina que coordina y controla (**Secretaría / Jefatura**) y el profesional que certifica ante la **AGC** (**Firmante**).

**mant_asc** reúne todo ese seguimiento en un solo lugar, accesible desde la computadora y desde el celular:

- **Padrón completo de edificios y ascensores:** dirección, administración, encargado, horarios de atención, pisos, tipo de cada ascensor y ubicación exacta en el mapa de la provincia de Buenos Aires.
- **Responsables claros por edificio (Terna):** cada consorcio tiene asignado su **RT de Calle**, su **Firmante AGC** y su **ECA**.
- **Seguimiento mensual con Semáforo:** sabés al instante qué edificios ya se visitaron, cuáles están pendientes y cuáles vienen atrasados, y podés **reasignar un edificio a otro técnico** en segundos.
- **Control en calle desde el celular (incluso sin señal):** el técnico ve en el mapa qué edificios están abiertos en ese momento, confirma su presencia al llegar, deja constancia con foto si no lo dejaron pasar y completa la inspección con **fotos obligatorias** y **firma digital del encargado**.
- **Reacción rápida ante fallas graves:** cuando un ascensor queda *Fuera de Servicio* o tiene una *Falla Crítica*, salta una alerta inmediata en oficina, se emite el **PDF Legal MAICON S.R.L.**, aparece la alerta con foto y remito en el **Portal ECA**, y al aprobarse llega automáticamente por **Chat privado** al Firmante y a la ECA.
- **Auditoría visual para firmar ante la AGC:** el Firmante revisa las fotos obligatorias y la conformidad del encargado antes de autorizar.
- **Chat Operativo integrado:** toda la comunicación queda ordenada por edificio dentro del sistema, cuidando la privacidad de cada conservadora.

### Quién es quién en la aplicación

| Perfil | Quién es | Qué puede hacer |
|---|---|---|
| **RT de Calle** | El técnico que visita el edificio con su celular | Ve su Mapa del RT, registra visitas fallidas, completa la Inspección Técnica y usa el Chat Operativo |
| **Secretaría** | Oficina / coordinación operativa | Administra edificios, asigna ternas, controla el Semáforo, aprueba avisos críticos, revisa el Monitoreo de visitas y chatea con el equipo |
| **Firmante AGC** | Ingeniero / Responsable Técnico legal | Audita informes y fotos obligatorias, autoriza o rechaza la firma AGC y recibe avisos críticos por Chat |
| **ECA** | Empresa conservadora aliada | Consulta únicamente la cobertura y alertas de su propia flota, descarga remitos dejando constancia legal y usa el Chat en privado |
| **Administrador** | Responsable general del sistema | Tiene acceso completo y administra las cuentas, permisos y sesiones activas |

> **Privacidad garantizada entre empresas:** cada cuenta ve únicamente lo que corresponde a su función. Una conservadora (**ECA**) nunca puede ver los edificios, alertas ni conversaciones de otra empresa conservadora.

---

## 2. Antes de empezar

Sólo necesitás:
- Un navegador común (**Chrome**, **Edge** o **Firefox**) en la computadora o en el celular.
- La **dirección web** de tu empresa (te la entrega quien administra el sistema).
- Tu **usuario** y tu **contraseña** personales.

<details>
<summary>🧪 <strong>Si estás probando el entorno de capacitación (cuentas de práctica)</strong></summary>

En el entorno de prueba podés recorrer todos los perfiles usando la clave de práctica **`Demo-Clave-2026`**:

| Usuario | Perfil | Qué te permite recorrer |
|---|---|---|
| `demo.secretaria` | **Secretaría** | Edificios, ternas, Semáforo, Avisos, Monitoreo y Chat |
| `rt.beto`, `rt.ana`, `rt.carla`, `rt.diego` | **RT de Calle** | Mapa del RT, visitas fallidas, Inspección y Chat |
| `demo.firmante` | **Firmante AGC** | Auditoría de fotos, autorización AGC y Chat de avisos |
| `demo.eca` | **ECA (`ECA Demo`)** | Portal ECA, alerta crítica con foto, Remito y Chat privado |
| `demo.admin` | **Administrador** | Alta de usuarios, permisos y cierre remoto de sesiones |

*(En el sistema real de la empresa cada persona entra con su propio usuario y su contraseña privada).*

</details>

---

## 3. Ingresar, recuperar clave, buscador rápido, tema y salir

### Paso 1 · Entrar a la aplicación
1. Abrí la dirección web de `mant_asc`.
2. Escribí tu **usuario** y tu **contraseña** (podés tocar **Ver** para controlar lo que escribiste).
3. Tocá **Ingresar al Sistema**.

![Pantalla de ingreso con el botón Ingresar al Sistema resaltado](imagenes/01-ingreso.png)

### Paso 2 · Si olvidaste tu contraseña
1. En la pantalla de ingreso tocá **Olvidé mi contraseña**.
2. Escribí tu **usuario** o tu **correo electrónico** y tocá **Enviarme el enlace**.
3. Abrí tu correo y entrá al enlace para elegir una clave nueva.

![Pantalla Recuperar el acceso con el campo de usuario o email resaltado](imagenes/02-olvide-contrasena.png)

> Si tu cuenta todavía no tiene un correo electrónico cargado, pedile al Administrador que lo agregue desde *Usuarios y permisos*.

### Paso 3 · Conocer la pantalla principal y el menú lateral
A la **izquierda** encontrás únicamente las secciones habilitadas para tu perfil (cada puesto ve sólo las herramientas que necesita en su trabajo diario, evitando confusiones):
- **Secretaría y Administrador:** ven todas las pantallas de gestión y seguimiento (*Secretaría*, *Portal Firmante*, *Inspección Técnica*, *Portal ECA*, *Chat Operativo*, *Mapa sin conexión*, y *Usuarios y permisos* sólo para el Administrador).
- **Firmante AGC:** ve *Portal Firmante (RT Legal)*, *Chat Operativo* y *Mapa sin conexión*.
- **ECA (Conservadora):** ve *Portal ECA (Conservadoras)*, *Chat Operativo* y *Mapa sin conexión*.
- **RT de Calle:** ve *Mapa del RT*, *Inspección Técnica* y *Chat Operativo*.
- **Chat Operativo** muestra un globo azul cuando tenés mensajes sin leer.

![Pantalla principal con el menú lateral resaltado](imagenes/03-pantalla-principal.png)

### Paso 4 · Buscador rápido superior
Arriba a la derecha tenés un **buscador general** (también podés abrirlo tocando `Ctrl + K`). Escribí el nombre de un edificio, una calle, un ascensor (`M1`, `M2`) o el nombre de una sección para llegar directo sin buscar en los menús.

![Buscador rápido superior encontrando un edificio](imagenes/03b-buscador-global.png)

### Paso 5 · Cambiar entre tema oscuro y claro, sesión vencida y Cerrar sesión
Abajo a la izquierda, junto a tu nombre:
- El botón del **sol / luna** cambia al instante entre **modo oscuro** y **modo claro** (también adapta los colores del mapa).
- El ícono de **salida** cierra tu sesión. Usalo siempre que compartas una computadora o celular.
- **Cierre automático por vencimiento de sesión:** si tu sesión vence mientras dejaste la aplicación abierta (o si el Administrador la cierra de forma remota), el sistema vuelve solo a la pantalla de ingreso indicándote el motivo para que vuelvas a entrar. Si un RT de Calle está trabajando **sin señal**, la sesión **no se cierra** y todo lo que tenga cargado queda resguardado en el celular.

![Modo claro activado con el botón de tema resaltado](imagenes/04-cambiar-tema.png)

---

## 4. Gestión y monitoreo desde Secretaría

Esta es la pantalla central para coordinar edificios y monitorear a los RT de Calle. Al entrar en **Secretaría (Edificios y Máquinas)** tenés **cinco pestañas** arriba:
**Edificios y Máquinas · Asignación de Roles de Trabajo · Semáforo · Avisos a la ECA · Monitoreo**

---

### 4.1 Edificios y Máquinas (Padrón y Ficha Oficial)
1. A la izquierda figura la lista de **edificios empadronados**, con buscador por nombre o dirección y cantidad de ascensores.
2. Al elegir un edificio, a la derecha se abre su **Ficha Oficial**: datos de la administración, encargado y teléfono, pisos, horarios de acceso, ubicación en el mapa y listado de ascensores (`M1`, `M2`…).
3. Tocando **✏️ Editar Datos Operativos y Equipos** podés actualizar cualquier dato, modificar horarios o arrastrar el pin en el mapa.
4. Arriba a la derecha tenés tres botones clave:
   - **🗺️ Vista Mapa**: ubica todos los consorcios sobre el mapa.
   - **Importar Excel AGC**: carga varios edificios y máquinas de una sola vez desde la planilla oficial de la AGC. **Si la planilla no trae coordenadas, el sistema ubica automáticamente cada dirección de CABA en el mapa.** A los edificios de fuera de la Capital se les marca el punto a mano.
   - **+ Alta de Nuevo Consorcio**: agrega un edificio nuevo manualmente.

![Pestaña Edificios y Máquinas con lista de consorcios y ficha oficial](imagenes/05-edificios-y-maquinas.png)

---

### 4.2 Dar de alta un edificio nuevo
1. Tocá **+ Alta de Nuevo Consorcio**.
2. Completá el formulario (los campos con `*` son obligatorios):
   - **Datos del inmueble y consorcio:** nombre`*` y dirección`*`.
   - **Datos de la administración:** razón social, teléfono y correo para notificaciones.
   - **Datos operativos para la calle:** nombre y teléfono del encargado, pisos del edificio y **horarios de atención** por día (esto le indica al RT en su mapa si el edificio está abierto o cerrado).
   - **Ubicación automática en el mapa:** apenas escribís la calle y altura en CABA (o tocás **Ubicar dirección en el mapa**), el sistema **coloca solo el pin rojo en la cuadra exacta** y centra el mapa. Si hay varias calles posibles te muestra opciones para elegir con un clic, y siempre podés arrastrar el pin a mano si querés ajustar la esquina (lo mismo funciona al editar un consorcio existente).
   - **Edificios fuera de la Capital:** la búsqueda automática solo conoce direcciones de CABA. Para un edificio de la provincia, mové y acercá el mapa hasta la cuadra y **hacé clic para poner el pin**.
   - **Máquinas AGC:** agregá cada ascensor con su referencia (`M1`, `M2`…), tipo (**Tracción**, **Hidráulico** o **Montavehículos**) e indicá si comparten sala de máquinas.
   - **4. Terna de Responsables (Opcional):** podés elegir desde el mismo formulario al **RT de Calle**, al **Firmante AGC** y a la **ECA** directamente de la lista de **Usuarios del sistema** ya creados. El teléfono y el correo se completan solos y aparece una confirmación verde (**✓ Vinculado a la cuenta del sistema**). Así, apenas guardás el edificio, ya aparece de inmediato en el mapa del técnico, en el portal del Firmante y en el portal de la conservadora. *(Si preferís, podés dejar los tres campos vacíos y asignar la terna después; si la empezás a cargar a medias, el sistema te avisa qué falta antes de guardar).*
3. Tocá el botón final para guardar.

![Alta de consorcio ubicando automáticamente el pin en el mapa](imagenes/06-alta-consorcio.png)

![Sección 4 Terna de Responsables en el Alta de Consorcio con cuentas vinculadas](imagenes/06b-alta-consorcio-terna.png)

---

### 4.3 Vista Mapa de toda la cartera
Al tocar **Vista Mapa** ves todos tus edificios ubicados en el mapa.
- El botón indica cuántos edificios tienen ubicación cargada (por ejemplo `4/5`).
- Usá **+** y **−** para acercar o alejar. Si hay varios edificios muy cerca, acercá el mapa para leer todos los nombres con claridad.

![Vista Mapa con todos los edificios empadronados](imagenes/07-vista-mapa.png)

---

### 4.4 Asignación de Roles de Trabajo (Terna de responsables)
Cada edificio lleva asignada su **terna de tres responsables**:
1. **RT de Calle** (técnico que recorre el edificio)
2. **Firmante AGC** (profesional que revisa y firma)
3. **ECA** (empresa conservadora aliada)

Desde esta pestaña elegís a cada responsable directamente desde el listado de **Usuarios del sistema** (sin tener que escribir usuarios a mano):
- Al elegir a una persona o conservadora, su **teléfono** y **correo electrónico** se completan automáticamente desde *Usuarios y permisos* y aparece el aviso verde **✓ Vinculado a la cuenta del sistema**.
- Si alguien escribe un nombre suelto que no corresponde a una cuenta activa, el sistema muestra una advertencia en amarillo para evitar errores de vinculación.
- Cuando los tres responsables están guardados, el edificio figura como **ASIGNADO** y aparece al instante en el Semáforo, el Mapa del RT, el Portal Firmante, el Portal ECA y el Chat Operativo. Si cambiás un técnico por otro, el anterior deja de ver el edificio y el nuevo lo ve de inmediato.

![Pestaña Asignación de Roles de Trabajo eligiendo usuarios reales del sistema](imagenes/08-asignacion-de-roles.png)

---

### 4.5 Semáforo mensual y reasignación de RT de Calle
El **Semáforo** es la herramienta clave para controlar el cumplimiento mensual de los técnicos:

| Color | Qué indica |
|---|---|
| 🟢 **Verde** | El edificio ya fue inspeccionado este mes, o está pendiente pero estamos entre el **día 1 y el 10** |
| 🟡 **Amarillo** | Sigue pendiente entre el **día 11 y el 20** del mes |
| 🔴 **Rojo** | Sigue pendiente desde el **día 21 en adelante** (requiere atención prioritaria) |

Podés cambiar la fecha en **Ver el semáforo al día** para revisar cómo estaba o cómo se proyecta cualquier día del mes.

![Pestaña Semáforo mensual con contadores y mapa por color](imagenes/09-semaforo.png)

#### Reasignar un edificio a otro técnico
Si un RT se atrasa, se enferma o está sobrecargado:
1. En la lista debajo del mapa (o tocando un pin rojo), tocá **Reasignar**.
2. Se abre un panel que muestra el **RT actual** y te recomienda automáticamente un **RT sugerido** (el técnico que menos edificios pendientes tiene ese mes).
3. Elegí al nuevo técnico y tocá **Confirmar reasignación**. El movimiento queda registrado a tu nombre en *Reasignaciones registradas* y el edificio aparece de inmediato en el mapa del nuevo técnico.

![Botón Reasignar en la lista del Semáforo](imagenes/10-semaforo-reasignar.png)

![Panel de reasignación con RT sugerido y botón Confirmar reasignación](imagenes/10b-reasignar-panel.png)

---

### 4.6 Alertas críticas en tiempo real y Bandeja «Avisos a la ECA»
Cuando un RT de Calle detecta una **falla crítica** en el checklist o deja un ascensor **Fuera de Servicio / Reparación Urgente** desde el reporte de parada:

1. **Aviso inmediato en pantalla y círculo flotante 🚨:**
   - Aparece una tarjeta roja urgente abajo a la derecha (sin tapar botones ni pestañas) en **Secretaría**, **Administrador** (todas las fallas) y en el **Portal Firmante** (sólo las de sus edificios).
   - La **alarma sonora** avisa hasta que alguien abre la alerta con **Entendido** o **Ver informe técnico**; al abrirla se silencia en todas las pantallas y las fechas del informe se muestran siempre en **hora de Buenos Aires y formato de 24 horas** (por ejemplo `15/12/2026 11:10`).
   - Al tocar **Entendido**, el aviso **no se pierde**: se achica en un **círculo flotante 🚨** abajo a la derecha con la cantidad de fallas pendientes, que te acompaña en todas las secciones (y al tocarlo vuelve a abrir la tarjeta).
   - Cuando la falla ya se resolvió, **Secretaría** o el **Administrador** tocan **Marcar como solucionada** y confirman: queda registrado **quién y cuándo** la resolvió y desaparece en vivo de todas las pantallas sin recargar. *(El Firmante puede consultar el círculo de sus edificios, pero sólo Secretaría o el Administrador pueden marcarla como solucionada).*

![Alerta de falla crítica en tiempo real con botones Ver informe técnico, Entendido y Marcar como solucionada](imagenes/11b-alerta-falla-tiempo-real.png)

![Círculo flotante de falla crítica abajo a la derecha después de tocar Entendido](imagenes/11c-alerta-circulo-flotante.png)

2. **Revisión, aprobación o cierre sin enviar en «Avisos a la ECA»:** tanto las fallas críticas del checklist como las **paradas Fuera de Servicio** ingresan automáticamente en esta bandeja como *Pendiente de revisión* (ningún aviso formal sale sin tu aprobación):
   - Podés abrir el detalle con **Ver informe** y bajar el documento formal con **Descargar PDF Legal** (con membrete oficial **MAICON S.R.L.** y código de verificación de autenticidad).
   - Al tocar **Aprobar y enviar**, el sistema realiza todo automáticamente:
     1. Envía un **mensaje privado por Chat Operativo al Firmante** asignado (con etiqueta del edificio y un enlace al informe válido por 7 días sin contraseña).
     2. Envía un **mensaje privado por Chat Operativo a la ECA** del edificio con el mismo enlace seguro.
     3. Envía el **correo electrónico con el PDF Legal adjunto** a la ECA (si el correo de la empresa está conectado; si hubiera un error de envío, podés reintentarlo con un clic).
   - **Si la falla ya fue marcada como solucionada antes de enviar el aviso:** en la bandeja se señala claramente **«Falla solucionada por [usuario] el [fecha y hora de Buenos Aires]»** y Secretaría decide libremente entre enviarlo igual (**Aprobar y enviar**) o tocar **Cerrar sin enviar** (pide confirmación, registra quién lo cerró y cuándo, no envía mensajes ni correos, y mantiene siempre disponible **Descargar PDF Legal**).
   - Debajo de cada aviso enviado queda el registro exacto de qué salió (**Chat al Firmante: enviado**, **Chat a la ECA: enviado**, **Correo a la ECA**).

![Bandeja Avisos a la ECA con aviso pendiente y aviso enviado por Chat](imagenes/11-avisos-a-la-eca.png)

![Aviso de falla ya solucionada en Avisos a la ECA con el botón Cerrar sin enviar resaltado](imagenes/11d-avisos-falla-solucionada-cerrar.png)

---

### 4.7 Monitoreo general de visitas y Visor de fotos
Acá controlás **ascensor por ascensor** todo lo que ocurrió en el mes:
- **Filtros:** buscá por dirección, por ECA, por inspector o por estado (**Recorrida**, **Advertencia**, **Pendiente de Visita**).
- **Qué ves y podés hacer en cada fila:**
  - **Recorrida:** el técnico completó la visita. Podés tocar **Ver fotos e informe** y **Enviar Remito a ECA**.
  - **Advertencia:** el técnico fue al edificio pero no pudo inspeccionar (por ejemplo, encargado ausente o sala cerrada). Se habilita el botón **Reclamar a Admin** para dejar registro del reclamo a la administración del consorcio.
  - **Pendiente de Visita:** todavía no fue visitado en el mes.

![Pestaña Monitoreo mostrando Advertencia, Recorrida y Pendiente de Visita](imagenes/12-monitoreo.png)

Al tocar **Ver fotos e informe** se abre la ventana de auditoría visual donde ves las fotos tomadas por el técnico (**Frente de cabina y botonera**, **Cables de tracción**, fotos de fallas o paradas) y el informe completo.

![Visor Ver fotos e informe desde Secretaría](imagenes/12b-monitoreo-visor-fotos.png)

<details>
<summary>✅ <strong>Resumen de control diario para el Ingeniero en Jefe / Secretaría</strong></summary>

- [ ] Revisar si hay alguna **alerta crítica** (tarjeta o círculo flotante 🚨), aprobar o cerrar sin enviar en *Avisos a la ECA* y marcarla como solucionada al resolverla.
- [ ] Mirar el **Semáforo** del mes y reasignar edificios en amarillo o rojo al técnico con menor carga.
- [ ] Controlar en **Monitoreo** las visitas en **Advertencia** y gestionar el reclamo con la administración.
- [ ] Revisar las fotos obligatorias y respuestas en el **Chat Operativo**.

</details>

---

## 5. Trabajo del RT de Calle (desde el celular)

La pantalla del RT de Calle está pensada para usarse **con el celular en la mano frente al edificio**, incluso en zonas o sótanos sin señal.

### 5.1 Primer ingreso: Aviso de uso de ubicación (Ley 25.326)
La primera vez que un técnico entra, ve un aviso claro que explica que su ubicación se usa **únicamente para confirmar que está en el edificio al iniciar una inspección o dejar constancia de una visita fallida**. La aplicación **no rastrea al técnico ni graba su recorrido**. Debe aceptarlo una sola vez para comenzar.

![Pantalla de consentimiento de ubicación Ley 25.326 en el celular](imagenes/20-celular-consentimiento.png)

### 5.2 Mapa del RT y menú inferior de 3 botones
Al ingresar ve el saludo con la hora, su **Mapa del RT** con los edificios pendientes y abajo **3 botones fijos**:
- **Mapa** (recorrido del día y visitas fallidas)
- **Inspección** (planilla de control del edificio iniciado)
- **Chat** *(con contador azul de mensajes sin leer)*

Los pines del mapa se pintan automáticamente según la hora actual y los horarios cargados del consorcio:
- 🟢 **Verde — Abierto ahora:** el edificio está en horario de ingreso.
- 🔴 **Rojo — Cerrado:** fuera de horario en este momento.
- 🟡 **Amarillo — A coordinar:** sin horario cargado; conviene llamar al encargado antes de ir.

![Mapa del RT en el celular con los 3 botones inferiores resaltados](imagenes/18-celular-mapa-del-rt.png)

### 5.3 Tarjeta del edificio y confirmación de llegada
Al tocar cualquier pin se abre la **Tarjeta del edificio**:
- Muestra la dirección, si está abierto o cerrado, el nombre y teléfono del encargado (con botón para llamarlo) y los horarios de toda la semana.
- **🧭 Cómo llegar:** abre la aplicación de mapas del celular con el recorrido armado.
- **Verificar que estoy en el edificio:** comprueba que el técnico está en el lugar y habilita **Iniciar inspección**, cargando automáticamente los ascensores de ese edificio.

![Tarjeta del edificio en el celular con botón Verificar que estoy en el edificio](imagenes/19-celular-tarjeta-del-edificio.png)

### 5.4 Visita Fallida (cuando no se puede ingresar)
Si el técnico llega al edificio y no puede realizar la inspección (encargado ausente, sin llaves de sala de máquinas, acceso impedido):
1. En **Edificios pendientes de hoy**, toca **No se pudo realizar la inspección**.
2. Selecciona la **Causa**, saca una **Foto del ingreso** y guarda la constancia. La **ubicación** y la **hora del celular** se completan solas y no se pueden modificar.
3. **Qué sucede automáticamente en todo el sistema:**
   - El edificio sale de sus pendientes del día (el sistema exige al menos **1 día** entre visitas fallidas).
   - Todas las máquinas del edificio pasan a estado **«Advertencia»** en *Secretaría (Monitoreo)*, *Portal Firmante* y *Portal ECA*.
   - **Regla de 3 advertencias:** en la **1.ª y 2.ª advertencia** queda registrada la constancia formal para reclamar a la administración; en la **3.ª advertencia**, el edificio queda **bloqueado** fuera del recorrido y aplica un **recargo del 45 % en facturación** (una única vez por máquina no inspeccionada; Secretaría o el Administrador pueden anular el recargo y desbloquearlo si se acuerda con el consorcio).

![Constancia de visita fallida en el celular](imagenes/19b-celular-visita-fallida.png)

### 5.5 Trabajar sin señal
Si el técnico descargó el mapa una vez con Wi-Fi (tocando **Descargar mapa para usar sin señal**):
- Aunque se quede sin señal, **sigue viendo las calles, sus pines y la lista de edificios** con un aviso claro indicando de qué hora son los últimos datos guardados.
- Si ya inició una inspección, puede completar toda la planilla y sacar las fotos **sin internet**: todo se guarda en el celular y se envía solo al recuperar señal.

![Mapa del RT funcionando sin señal en el celular](imagenes/25-celular-sin-conexion.png)

---

## 6. Inspección Técnica (Checklist y fotos obligatorias)

Cuando el RT toca **Iniciar inspección** desde el Mapa del RT, se abre la inspección con los **equipos reales de ese edificio**.

### Paso 1 · Indicar si el ascensor está en uso
1. Arriba se ve el edificio activo, un aviso verde que confirma que los datos se van guardando automáticamente en el celular y el botón **Limpiar borrador**.
2. El técnico elige el ascensor (`M1`, `M2`…) y confirma su tipo (*Tracción*, *Hidráulico* o *Montavehículos*).
3. Responde **«¿El equipo está en uso?»**:
   - **SÍ, EN USO:** habilita las fotos obligatorias y las pestañas de inspección.
   - **NO, FUERA DE SERVICIO:** pide el motivo y una foto del equipo. Al confirmarlo, registra la parada y genera una **Alerta Crítica automática** en el Portal ECA y en Secretaría.

![Pantalla de Inspección Técnica iniciada desde un edificio real](imagenes/14-inspeccion-tecnica.png)

### Paso 2 · Fotos obligatorias del equipo (Normativa AGC)
El sistema no deja cerrar el informe sin las fotos obligatorias, **incluso si el ascensor funciona perfecto**:
- **Ascensores de Tracción o Montavehículos:** exige **Frente de cabina y botonera** y **Cables de tracción**.
- **Ascensores Hidráulicos:** exige sólo **Frente de cabina y botonera** (la pantalla aclara automáticamente que no lleva cables de tracción).

![Sección Fotos obligatorias del equipo y solapas del checklist](imagenes/14b-inspeccion-fotos-obligatorias.png)

### Paso 3 · Completar las 5 solapas y cerrar con firma digital
1. El técnico recorre las 5 solapas: **Sala de Máquinas · Cabina · Accesos · Caja · Fosa**.
   - Si varios ascensores comparten sala de máquinas, los puntos de **Entorno compartido** se copian solos a los demás equipos de esa sala para evitar cargarlos dos veces.
   - En **Accesos**, las fallas se anotan directamente sobre los **pisos reales** del edificio.
   - Ante cualquier anomalía se puede adjuntar foto específica y observaciones.
2. Completados todos los equipos, toca **Consolidar Informe y Proceder a Firma**.
3. El **encargado o administrador** completa su nombre, apellido, carácter y DNI, y **firma con el dedo en la pantalla**.
4. Al confirmar, el informe queda **cerrado y protegido contra alteraciones**, las máquinas pasan a estado **Recorrida** en todo el sistema y quedan listas para la auditoría del **Firmante AGC**.

---

## 7. Portal Firmante (RT Legal)

Es el panel donde el profesional responsable audita las visitas del mes y certifica las firmas ante la AGC.

### Vista general
- **Menú limpio por puesto:** el Firmante ve en la barra izquierda únicamente sus secciones (*Portal Firmante*, *Chat Operativo* y *Mapa sin conexión*).
- **5 indicadores superiores:** Total de máquinas, Recorridas, Pendientes, Advertencias y Autorizadas AGC.
- **Tarjetas por ascensor:** muestran edificio, conservadora (ECA), técnico que realizó la visita, mes en curso y estado (**Recorrida**, **Pendiente de visita** o **Advertencia**).
- **Alertas de parada crítica en la tarjeta:** si un técnico reportó un ascensor **Fuera de Servicio** o para **Reparación Urgente**, la tarjeta muestra un recuadro destacado con el motivo, el estado (*Pendiente de confirmación* / *Confirmado*) y los botones **✓ Confirmar parada** y **✕ Rechazar parada** para que el Firmante resuelva al instante.

![Portal Firmante con alerta de equipo Fuera de Servicio y botones Confirmar o Rechazar parada](imagenes/13c-firmante-alerta-parada.png)

![Portal Firmante mostrando el menú lateral exclusivo del rol y aviso de falla crítica abajo a la derecha](imagenes/13d-firmante-menu-rol.png)

### Auditoría Técnica y autorización de firma
Al tocar **Auditar Informe y Fotos** se abre la ventana de **Auditoría Técnica**:
1. **Estado de la inspección:** técnico, fecha/hora exacta y empresa conservadora.
2. **Fotos obligatorias (Normativa AGC):** muestra las fotos reales de **Cables de Tracción** y **Frente de Cabina y Botonera** con el sello **✓ PRESENTE**.
3. **Conformidad del consorcio:** muestra la firma digital del encargado/administrador sobre fondo blanco de alto contraste (**✓ FIRMADO**), fácil de leer tanto en modo oscuro como claro.
4. **Decisión del Firmante:**
   - **Autorizar Firma AGC:** aprueba la inspección y actualiza en el acto el porcentaje certificado del mes en el Portal ECA.
   - **Rechazar:** devuelve el informe a Secretaría con el motivo para su corrección dentro de un plazo de **5 días hábiles**.

![Ventana de Auditoría Técnica con fotos obligatorias y firma del encargado](imagenes/13b-firmante-auditoria.png)

> **Control de permisos:** únicamente un usuario con perfil **Firmante** puede autorizar firmas AGC. Secretaría y Administrador pueden mirar esta pantalla en modo consulta, pero no firmar.

---

## 8. Portal ECA (Empresas Conservadoras)

Es el portal de seguimiento exclusivo para cada empresa conservadora aliada. Es **de sólo lectura** sobre la flota y cada ECA **ve únicamente sus propios edificios y alertas**.

1. Arriba figura el nombre de la conservadora y el selector **Período / Mes** (arranca automáticamente en el mes actual de Buenos Aires). Si entra Secretaría o el Administrador, el selector de empresa incluye automáticamente todas las conservadoras creadas en *Usuarios y permisos*.
2. **Alertas Críticas de Flota** *(aparecen apenas un ascensor queda Fuera de Servicio o con Reparación Urgente)*:
   - Muestra el equipo, edificio, motivo, fecha/hora y la **foto de la cabina**.
   - Al tocar **Descargar Remito de Notificación**, la ECA obtiene el comprobante oficial en PDF y queda registrado su **Acuse de Recibo Legal**. Si pasan 24 horas sin registrar el acuse, el sistema recuerda a la ECA, y a las 48 horas alerta a Secretaría.
3. **Medidor de Cobertura Mensual:** gráfico circular de avance certificado + totales de **Flota Total**, **Inspeccionadas**, **Firmadas (Legal AGC)**, **Pendientes de visita** y **Con Advertencia**.
4. **Flota Asignada:** lista completa de sus ascensores con código AGC, edificio, técnico asignado, estado de visita y certificación legal.

![Portal ECA con alerta crítica con foto, remito, medidor de cobertura y flota](imagenes/15-portal-eca.png)

---

## 9. Chat Operativo

El **Chat Operativo** centraliza las comunicaciones de trabajo dentro de la aplicación para no mezclarlas con celulares personales y mantener todo ordenado por edificio.

### 9.1 Funciones principales del Chat
- **Grupo General (Operarios e Ingenieros):** sala compartida entre Secretaría, RT de Calle, Firmantes y Administradores.
- **Chats privados (1 a 1):** elegí cualquier integrante en la lista izquierda (cada uno muestra su función: *Secretaría*, *Técnico RT*, *Ing. Legal*, *ECA · Nombre*, *Admin*).
- **Vincular un edificio y ascensor al mensaje:** antes de enviar, podés elegir el edificio en `(Opcional) Vincular Edificio…` y escribir la máquina (`M1`, `M2`). El mensaje aparece rotulado (`📍 DEMO Corrientes 100 · Ascensor M1`) para que todos sepan de qué equipo se habla.
- **Fotos livianas y enlaces:** las fotos se achican automáticamente al enviarlas para no gastar datos ni demorar el chat. Tocando cualquier foto se ve grande y se cierra con la tecla **`Escape`**.
- **Mensajes sin leer y notificaciones:** muestra contadores en cada conversación, en el menú lateral y en la pestaña del navegador. Con **Activar avisos del chat** recibís avisos en pantalla aunque estés trabajando en otra pestaña.
- **Conexión y horarios claros:** indica si estás **● Conectado**, avisa de inmediato si un mensaje no pudo salir por falta de señal, y agrupa los mensajes por día (*Hoy*, *Ayer*, fecha) en formato de 24 horas.

![Chat Operativo en Grupo General con etiquetas de edificio, foto y no leídos](imagenes/21-chat-grupo-general.png)

### 9.2 Avisos críticos automáticos para el Firmante
Cada vez que Secretaría aprueba una falla crítica en *Avisos a la ECA*, el **Firmante** recibe automáticamente un **mensaje privado** con la etiqueta del edificio, la descripción de la falla, quién la aprobó y un **enlace directo al informe** (se abre sin pedir contraseña y vence a los 7 días).

![Aviso crítico aprobado recibido por el Firmante en el Chat privado](imagenes/22-chat-aviso-privado-firmante.png)

### 9.3 El Chat desde el celular del RT de Calle
En el celular el Chat se adapta a pantalla chica: primero ves tus conversaciones con los avisos de mensajes pendientes y al tocar una entrás directo al hilo. El **cuadro para escribir, el botón de foto y «Enviar» quedan siempre visibles por encima de la barra inferior** sin tener que desplazar la página (sólo se deslizan los mensajes de la conversación).

![Chat Operativo desde el celular del RT de Calle con el cuadro de escritura siempre visible encima de la barra inferior](imagenes/24-celular-chat-rt.png)

### 9.4 Privacidad del Chat para las ECA
Las empresas conservadoras también usan el **Chat Operativo**, pero con reglas estrictas de confidencialidad:
- **No ven el Grupo General:** sólo tienen **conversaciones privadas** con Secretaría, Administrador y el personal asignado a sus propios edificios.
- **Nunca ven a otras conservadoras** ni a edificios que no les pertenecen.
- Reciben automáticamente los avisos críticos aprobados de sus ascensores y pueden coordinar la respuesta de la cuadrilla en el mismo hilo con Secretaría.

![Chat de la ECA mostrando sólo conversaciones privadas sin grupo general](imagenes/23-chat-portal-eca.png)

---

## 10. Mapa sin conexión (para trabajar sin señal)

Los mapas de la aplicación cubren **toda la provincia de Buenos Aires**. La sección **Mapa sin conexión** permite guardarlo una sola vez en el celular o la computadora:

1. Con **Wi-Fi**, entrá a **Mapa sin conexión** (en el celular también está el botón debajo del Mapa del RT).
2. Tocá **Descargar mapa para usar sin señal** (ocupa unos **50 MB**).
3. Cuando termina, queda confirmado con el tamaño y la fecha.
4. Desde ese momento los mapas funcionan **aunque no tengas señal**: con todas las calles en **CABA, el conurbano y La Plata**, y con rutas, localidades y costa en el resto de la provincia. Con conexión, las calles que faltan se completan solas, y lo que ya está guardado no gasta datos.

> Si ya habías bajado el mapa anterior, el de la Capital (10,7 MB), vas a ver **«Hay una versión más nueva del mapa»**: tocá **Actualizar el mapa** con Wi-Fi. Mientras no lo hagas, el que tenés sigue funcionando en CABA.

![Pantalla Mapa sin conexión con el botón de descarga resaltado](imagenes/16-mapa-sin-conexion.png)

---

## 11. Administración de usuarios y permisos

Sólo el **Administrador** ve la pantalla **Usuarios y permisos**.

### Dar de alta o editar una persona
1. Entrá a **Usuarios y permisos**.
2. En **Nueva cuenta**, completá **Usuario**, **Nombre y apellido**, **Email**, **Teléfono (opcional)** y elegí el **Rol** (*RT de Calle*, *Secretaría*, *Firmante AGC*, *ECA* o *Administrador*). Si es una **ECA**, indicá a qué empresa conservadora pertenece.
   - El **teléfono** y el **email** cargados acá se autocompletan solos cuando Secretaría elige a esa persona en la terna de un edificio.
   - También podés actualizar el teléfono de cualquier cuenta ya creada usando el botón **Editar** en la tabla *Cuentas del sistema*.
3. **Contraseña (opcional):** **lo más seguro es dejarla vacía**. Así la persona genera su propia clave desde *Olvidé mi contraseña* y nadie más la conoce. Si preferís escribirla, debe tener al menos **10 caracteres**.
4. Tocá **Crear usuario**.

### Cerrar sesiones ante pérdida o robo de un celular
En la lista **Cuentas del sistema** figura cada persona con su perfil, correo, teléfono y sesiones activas. Si un técnico **pierde o le roban el celular**, tocá **Cerrar sesiones** en su fila: el sistema lo desconecta al instante de todos los dispositivos.

![Pantalla Usuarios y permisos con campo Teléfono opcional y botón Editar](imagenes/17-usuarios-y-permisos.png)

---

## 12. Canales de aviso (Chat interno, correo electrónico y WhatsApp)

- **Chat Operativo (canal principal activo):** apenas Secretaría aprueba un aviso de falla crítica, el mensaje llega en el acto al **Firmante** y a la **ECA** por chat privado, con el enlace al informe válido por 7 días y registro de envío.
- **Correo electrónico oficial:** se utiliza para enviar el enlace de *Olvidé mi contraseña* y para mandar el **PDF Legal MAICON S.R.L.** adjunto a la ECA. *(Si todavía no se conectó el correo de la empresa, los avisos salen igual por el Chat Operativo y el PDF Legal se puede descargar con un clic desde Secretaría para reenviarlo manualmente).*
- **WhatsApp externo (en pausa):** actualmente el envío externo por WhatsApp se encuentra pausado por decisión operativa, ya que todos los avisos urgentes llegan en vivo y sin costos extra por el **Chat Operativo** dentro de la aplicación.

---

## 13. Problemas comunes

<details>
<summary>🔑 <strong>No puedo ingresar o no me llega el correo de recuperación</strong></summary>

- Revisá mayúsculas y minúsculas de tu usuario y clave (usá el botón **Ver**).
- Si pediste recuperar tu clave, revisá la carpeta de **Spam / Correo no deseado**.
- Si tu cuenta no tiene correo cargado, pedile al Administrador que lo agregue en *Usuarios y permisos*.

</details>

<details>
<summary>🧭 <strong>No veo alguna de las pantallas del manual en mi menú</strong></summary>

Es normal: cada perfil ve únicamente las pantallas que usa en su tarea diaria. Por ejemplo, *Usuarios y permisos* es exclusiva del Administrador, y el RT de Calle sólo ve *Mapa del RT*, *Inspección Técnica* y *Chat Operativo*.

</details>

<details>
<summary>🗺️ <strong>Un edificio no aparece en el mapa o el mapa no se ve sin señal</strong></summary>

- Si falta un edificio en el mapa: abrí su ficha en *Secretaría › Edificios y Máquinas*, tocá **Editar** y ubicá el pin sobre la dirección correcta. (Igualmente aparece en todas las listas).
- Si no se ve sin señal: con Wi-Fi, entrá a **Mapa sin conexión** y tocá **Descargar mapa para usar sin señal** una sola vez.

</details>

<details>
<summary>📷 <strong>El sistema no me deja cerrar o autorizar una inspección</strong></summary>

- Revisá que hayas respondido **¿El equipo está en uso?** en **todos** los ascensores del edificio.
- Verificá que estén cargadas las **Fotos obligatorias**: *Frente de cabina y botonera* (en todos) y *Cables de tracción* (en equipos de tracción).
- Si entraste directo a *Inspección Técnica* sin elegir edificio, volvé primero al **Mapa del RT**, tocá el edificio y apretá **Iniciar inspección** estando en el lugar.

</details>

<details>
<summary>💬 <strong>No me suenan los avisos del Chat o la ECA no ve el Grupo General</strong></summary>

- Para recibir avisos cuando mirás otra pestaña, entrá a **Chat Operativo** y tocá **Activar avisos del chat** (y aceptá el permiso que pide el navegador).
- Que una **ECA** no vea el Grupo General es intencional por privacidad: las conservadoras sólo tienen conversaciones privadas con la oficina y el personal de sus propios edificios.

</details>

<details>
<summary>📱 <strong>Un técnico perdió el celular con la sesión abierta</strong></summary>

Avisale de inmediato al Administrador para que entre a **Usuarios y permisos** y toque **Cerrar sesiones** en esa cuenta. El acceso queda bloqueado al instante en todos los equipos.

</details>

<details>
<summary>🔒 <strong>La aplicación volvió sola a la pantalla de ingreso</strong></summary>

Si tu sesión venció por tiempo de inactividad o fue cerrada por el Administrador mientras tenías la pestaña abierta, la aplicación te devuelve automáticamente a la pantalla de ingreso explicándote el motivo. Volvé a entrar con tu usuario y clave. *(Si un RT de Calle está sin señal en un sótano, su sesión no se cierra y sus borradores siguen guardados en el celular).*

</details>

---

## 14. Glosario simple

| Palabra | Qué significa |
|---|---|
| **AGC** | Agencia Gubernamental de Control: organismo de CABA que controla los ascensores |
| **ECA** | Empresa Conservadora Aliada: empresa encargada del mantenimiento mensual |
| **RT de Calle** | Técnico que recorre el edificio con el celular y realiza la inspección |
| **Firmante AGC** | Profesional responsable que audita y certifica ante la AGC |
| **Consorcio** | El edificio y su administración |
| **Máquina** | Cada ascensor del edificio (`M1`, `M2`, `M3`…) |
| **Terna** | El grupo de tres responsables de un edificio (RT de Calle, Firmante y ECA) |
| **Semáforo** | Panel de colores (Verde / Amarillo / Rojo) que muestra el avance mensual de visitas |
| **Advertencia** | Estado en el que quedan las máquinas de un edificio tras una visita fallida |
| **Falla crítica** | Falla grave de seguridad que genera alerta inmediata y aviso formal |
| **Remito y Acuse Legal** | Comprobante PDF que descarga la ECA dejando constancia legal de recepción |
| **PDF Legal MAICON S.R.L.** | Documento oficial de deslinde con membrete y código de verificación de autenticidad |
| **Fotos obligatorias** | Fotos de *Frente de cabina y botonera* y *Cables de tracción* exigidas en cada visita |
| **Borrador local** | Guardado automático dentro del celular para no perder nada si se corta la señal |

---

## 15. Notas importantes de funcionamiento

- **Toda la información queda resguardada de forma permanente:** edificios, ascensores, horarios, visitas, fotos obligatorias, visitas fallidas, paradas, avisos aprobados, remitos, acuses legales y mensajes del Chat Operativo se conservan siempre en el sistema.
- **Privacidad de ubicación (Ley 25.326):** el sistema nunca rastrea al técnico durante el día; sólo verifica la ubicación puntual al confirmar la llegada al edificio o registrar una visita fallida.
- **Trabajo sin señal:** con el mapa descargado, el técnico puede consultar sus edificios y completar/cerrar una inspección ya iniciada sin internet (se envía sola al recuperar señal). Para iniciar una visita nueva desde cero o aceptar el aviso legal del primer ingreso hace falta señal un momento.
- **Celulares compartidos:** cerrá sesión al terminar la jornada si el teléfono se comparte con otra persona.
- **Computadora vs. Celular:** las pantallas del RT (*Mapa*, *Inspección*, *Chat* y *Mapa sin conexión*) están optimizadas para el celular; las fichas administrativas extensas de *Secretaría* se trabajan mucho más cómodo desde computadora o tablet.
