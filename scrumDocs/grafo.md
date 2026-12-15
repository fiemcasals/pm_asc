# Grafo de Dependencias -- mant_asc

_Generado automaticamente el 2026-12-15T14:13:43.011Z -- no editar a mano, se sobreescribe en cada publicacion._

```mermaid
graph TD
  subgraph US_1791560828588["RO-01: RO-01: Setup del proyecto y entorno de desarrollo verificable"]
    REQ_1791560828605["RF-01: RO-01: Setup del proyecto y entorno de desarrollo verificable"]
  end
  subgraph US_1791560828711["HU-01: HU-01: Gestión y Alta de ECA y Máquinas"]
    REQ_1791909582859["RF-01: API y Modelo de Datos de Consorcios y Máquinas"]
    REQ_1791910394885["RF-02: UI de Secretaría: Carga y Ficha de Edificios y Máquinas"]
    REQ_1793979090598["RNF-01: Rechazar con 400 los textos que la base no puede guardar (carácter NUL)"]
    REQ_1794000103321["RNF-02: Evitar que las pruebas de integración fallen al correr en paralelo"]
    REQ_1794493276677["RF-03: Importar el listado Excel de la AGC (máquinas, ubicaciones y estados)"]
    REQ_1794493276926["RF-04: Horarios de atención por edificio editables por la Secretaría"]
    REQ_1794493998460["RF-05: Datos operativos del edificio y del equipo para la calle"]
    REQ_1795263643979["RF-06: Que la ficha del edificio y el alta de consorcio entren en un celular de 360 px"]
    REQ_1795263644577["RNF-03: Evitar que informes.e2e-spec falle de forma intermitente"]
  end
  subgraph US_1791560828789["HU-02: HU-02: Asignación de Roles Tripartitos por Edificio"]
    REQ_1791910395002["RF-01: API de Asignación Tripartita de Roles por Edificio"]
    REQ_1791910395101["RF-02: UI de Secretaría: Pestaña de Asignación de Roles de Trabajo"]
    REQ_1794015939180["RF-03: Evitar que un guardado pise una asignación más nueva"]
    REQ_1794015939447["RNF-01: Leer todas las ternas en una sola consulta"]
    REQ_1794493275904["RF-04: Porcentajes de pago y abono configurables por máquina"]
    REQ_1794582637611["RF-05: Guardar el teléfono y el email del RT de Calle en su usuario y usarlos al reasignar"]
    REQ_1795258625857["RF-06: Que reasignar o asignar la terna actualice la vista de firma de inmediato"]
  end
  subgraph US_1791560828979["HU-04: HU-04: Semáforo de Control Mensual y Reasignación Operativa"]
    REQ_1791910395389["RF-01: Motor de Control Semafórico por Antigüedad de Visita"]
    REQ_1791910395476["RF-02: Mapa de la Secretaría con el semáforo de edificios y reasignación sugerida"]
    REQ_1794582638375["RNF-01: Índice por fecha para el semáforo y medición con volumen"]
    REQ_1794582638528["RF-03: Refrescar el panel de reasignación cuando el RT del edificio cambió"]
    REQ_1795095941025["RF-04: [FIX] Script de entrega de HU-04 RF-02: la inspección de prueba la carga un RT y el login usa el certificado de mkcert"]
  end
  subgraph US_1791560829061["HU-05: HU-05: Tablero Dinámico de Monitoreo Backoffice"]
    REQ_1791910395565["RF-01: API de Monitoreo Backoffice y Acciones Comerciales"]
    REQ_1791910395676["RF-02: UI Tablero Dinámico de Monitoreo General (Backoffice)"]
    REQ_1795872287370["RF-03: [FIX] El backoffice rotula la foto del frente como «Frente de cabina y botonera»"]
  end
  subgraph US_1791560829152["HU-06: HU-06: Gestión de Fallas Críticas y Deslinde Legal"]
    REQ_1791910396411["RF-01: Recepción de Falla Crítica y Alerta Emergente en Secretaría"]
    REQ_1791910396553["RF-02: Generación de PDF Legal MAICON S.R.L. y envío por email a la ECA"]
    REQ_1794493274550["RF-03: Lista de Fallas Críticas definida por el cliente"]
    REQ_1794493274814["RF-04: Alerta de Falla Crítica también al RT Firmante y alarma sonora hasta que se abra"]
    REQ_1794493275052["RF-05: Estado del ascensor: el RT lo marca y el Firmante lo confirma"]
    REQ_1795011668144["RF-06: RT con sesión: fallas críticas y checklist solo para quien corresponde"]
    REQ_1795013508652["RF-07: Canal en tiempo real de fallas críticas con sesión"]
    REQ_1795263641766["RF-08: Guardar en PostgreSQL los informes de falla crítica y el estado del ascensor para que sobrevivan a un reinicio"]
  end
  subgraph US_1791560829237["HU-07: HU-07: Protocolo de Visitas Fallidas y Recargo de Tercera Visita"]
    REQ_1791910395756["RF-01: Gestión de Advertencias 1 y 2 por Visita Fallida y Email a Consorcio"]
    REQ_1791910395872["RF-02: Bloqueo por Advertencia 3 y Cálculo de Recargo del 45%"]
    REQ_1794013110546["RF-03: Persistir las visitas fallidas en PostgreSQL"]
    REQ_1794493275499["RF-04: Recargo del 45 % una sola vez por máquina no inspeccionada"]
    REQ_1794493275712["RF-05: Edificio bloqueado fuera del recorrido y mínimo 1 día entre visitas fallidas"]
    REQ_1794494000358["RF-06: Pantalla de constancia de visita fallida en el celular del RT"]
    REQ_1795285543235["RF-07: FIX: La lista «Edificios pendientes de hoy» del RT no se queda en «Cargando…» sin conexión"]
    REQ_1796069211848["RF-08: [FIX] Una visita fallida deja las máquinas del edificio en «Advertencia» en el backoffice, la vista de firma y el Portal ECA"]
  end
  subgraph US_1791560829306["HU-08: HU-08: Panel de Liquidación Rápida y Autorización de Firma AGC"]
    REQ_1791910395959["RF-01: API de Máquinas Asignadas y Autorización de Firma AGC"]
    REQ_1791910396039["RF-02: UI Portal del Usuario Firmante: Lista Limpia y Modal de Auditoría"]
    REQ_1794493276116["RF-03: Rechazo del Firmante vuelve a la Secretaría y plazo de 5 días hábiles"]
    REQ_1795010603476["RF-04: Portal del Firmante con sesión: cada Firmante ve y firma solo lo suyo"]
    REQ_1795263641124["RF-05: Guardar en PostgreSQL las máquinas, visitas y firmas del Portal Firmante para que sobrevivan a un reinicio"]
    REQ_1795263641491["RF-06: Retirar las máquinas de ejemplo de la vista de firma"]
    REQ_1795266849123["RF-07: Que el informe cerrado por el RT cree la visita en el Portal Firmante"]
    REQ_1795480710843["RF-08: El Portal Firmante pide la foto de cables sólo a los equipos con cables de tracción"]
    REQ_1795527710974["RF-09: Que el informe cerrado sólo cree visitas en las máquinas de su propio edificio"]
    REQ_1795879393954["RF-10: [FIX] Los scripts de entrega que prueban la API en vivo con las máquinas de ejemplo (MAQ-CORRIENTES, MAQ-SANTAFE, MAQ-CALLAO) usan equipos que existen"]
    REQ_1796068672996["RF-11: [FIX] Las pruebas de integración que todavía usan máquinas de ejemplo prueban con un edificio propio"]
  end
  subgraph US_1791560829397["HU-09: HU-09: Portal de Monitoreo de Cobertura para Empresas Conservadoras"]
    REQ_1791910396167["RF-01: API de Cobertura de Flota por Empresa Conservadora"]
    REQ_1791910396255["RF-02: UI Portal ECA: Dashboard de Solo Lectura y Medidor de Cobertura"]
    REQ_1796084995247["RF-03: [FIX] El Portal ECA y la vista de firma usan el mes actual en hora de Buenos Aires, no noviembre fijo ni el mes en UTC"]
  end
  subgraph US_1791560829468["HU-10: HU-10: Centro de Alertas Críticas y Acuse Legal en Portal ECA"]
    REQ_1791910396649["RF-01: Carteles de Alerta de Fuera de Uso y Reparación Urgente en Portal ECA"]
    REQ_1791910396729["RF-02: Descarga de Remito Técnico y Registro de Acuse de Recibo Legal"]
    REQ_1793980587652["RF-03: Registrar el acuse de recibo legal solo si quedó guardado en la base"]
    REQ_1794493276394["RF-04: Recordatorio a la ECA a las 24 h y aviso a la Secretaría a las 48 h sin acuse"]
    REQ_1794582638119["RF-05: Que el acuse de recibo guardado se vuelva a leer al reiniciar la API y no se duplique por alerta"]
    REQ_1794842211977["RF-06: FIX: Descarga del remito t�cnico en formato PDF oficial en Portal ECA"]
    REQ_1795004203523["RF-07: FIX: Los símbolos del remito PDF salen como caracteres rotos"]
    REQ_1795527711177["RF-08: Que un equipo marcado Fuera de Servicio o con Reparación Urgente genere la alerta del Portal ECA"]
    REQ_1795876195799["RF-09: [FIX] Las alertas dejan de llevar la foto adentro: el remito, el aviso y el backoffice la piden por la ruta"]
  end
  subgraph US_1791560829559["HU-11: HU-11: Avisos automáticos de fallas críticas al Firmante y a la ECA"]
    REQ_1794493273993["RF-05: Enviar los avisos a la ECA solo después de la revisión de la Secretaría"]
    REQ_1794493274385["RF-06: Link del aviso sin contraseña y válido por 7 días"]
    REQ_1795091473089["RF-07: FIX: Scripts de entrega desactualizados de HU-11, HU-15 y HU-18, y datos de demo de HU-04"]
    REQ_1795263642081["RF-11: Guardar en PostgreSQL los avisos de falla con su revisión y sus enlaces para que sobrevivan a un reinicio"]
    REQ_1795608267360["RF-15: Diagnóstico de seguridad con sesión: solo quien corresponde (las rutas de WhatsApp se retiraron)"]
    REQ_1795872286993["RF-16: Los avisos aprobados por la Secretaría llegan al Firmante por el chat interno"]
    REQ_1795872287077["RF-17: [FIX] Retirar el envío por WhatsApp de la API"]
    REQ_1795872287159["RF-18: [FIX] Retirar WhatsApp de las pantallas"]
    REQ_1795872287233["RF-19: [FIX] Retirar WhatsApp de la documentación, la configuración y los datos de demo"]
    REQ_1795892264624["RF-20: El aviso aprobado también le llega a la ECA por un mensaje privado del chat"]
  end
  subgraph US_1794486885074["HU-12: HU-12: Interfaz NEO Linear, Sidebar Colapsable y Buscador Global Inline"]
    REQ_1794486918351["RF-01: Shell Visual NEO Linear (Dark/Light), Sidebar Colapsable, Cobertura Neón y Buscador Global Inline"]
    REQ_1794488168014["RF-02: FIX: Corregir contraste de textos y contenedores en Modo Oscuro"]
    REQ_1795285543504["RF-03: FIX: Mostrar las horas en formato de 24 horas en toda la app"]
    REQ_1795610054276["RF-04: Retirar la telemetría de «Estado del sistema» y dejar el mapa sin conexión en su pestaña"]
  end
  subgraph US_1794486885243["HU-13: HU-13: Claridad Operativa y Limpieza de Obviedades en Portales ECA y Consorcios"]
    REQ_1794486918510["RF-01: Alertas Críticas del Portal ECA sin prefijos obvios ni códigos duplicados"]
    REQ_1794486918616["RF-02: Limpieza de badges obvios y jerga técnica en Portal ECA y Consorcios"]
  end
  subgraph US_1794493997927["HU-14: HU-14: Acceso por rol y sesión en el celular"]
    REQ_1794493998753["RF-01: API de autenticación y roles"]
    REQ_1794493998996["RF-02: Pantalla de ingreso"]
    REQ_1794493999191["RNF-01: Consentimiento de ubicación y revocación de sesiones"]
    REQ_1795263644283["RF-03: Cargar en los datos de demo un Firmante y un usuario de ECA con sesión"]
    REQ_1797291745950["RF-04: [FIX] Cerrar la sesión y volver al ingreso cuando la sesión vence con la app abierta"]
  end
  subgraph US_1794493998112["HU-15: HU-15: Aislamiento de datos entre ECA"]
    REQ_1794493999440["RNF-01: Row Level Security por ECA"]
    REQ_1794493999670["RNF-02: Acceso de RT y Firmante a edificios de varias ECA"]
    REQ_1794500686999["RF-01: Asociar la ECA al usuario y exponerla en la sesión"]
    REQ_1794500687294["RNF-03: Tomar la ECA y el rol del RLS desde la sesión del usuario"]
    REQ_1795008148136["RF-02: Portal ECA con sesión: cada ECA ve solo lo suyo"]
  end
  subgraph US_1794493998209["HU-16: HU-16: Mapa del RT y llegada al edificio"]
    REQ_1794493999840["RF-01: Mapa del RT con pines por horario"]
    REQ_1794494000129["RF-02: Tarjeta del edificio y validación de presencia a 30 m"]
    REQ_1795097971049["RF-03: Mapa base de CABA propio, que se dibuja sin conexión"]
    REQ_1795097971265["RF-04: Componente de mapa con pines por estado, zoom y nombres que no se pisan"]
    REQ_1795097971367["RF-05: Usar el mapa nuevo en las pantallas y retirar el dibujo anterior"]
    REQ_1795613107749["RF-06: Que los mapas se vean: el archivo del mapa va con el sitio y la app avisa cuando falta"]
    REQ_1795872287430["RF-07: [FIX] La guía de Android incluye el mapa en las pantallas donde se usa"]
  end
  subgraph US_1794493998283["HU-17: HU-17: Inspección técnica por solapas"]
    REQ_1794494000545["RF-01: Motor del checklist configurable"]
    REQ_1794494000700["RF-02: Selección de equipo y pregunta de uso"]
    REQ_1794494000869["RF-03: Reporte de parada de un equipo fuera de servicio"]
    REQ_1794494001043["RF-04: Pantalla de solapa generada desde el motor"]
    REQ_1794494001295["RF-05: Fotos por anomalía"]
    REQ_1794494001529["RF-06: Fallas por piso en Accesos"]
    REQ_1794494001754["RF-07: Navegación por estaciones y sala compartida"]
    REQ_1794494001967["RNF-01: Visita en curso sin señal"]
    REQ_1794494002220["RF-08: Las Fallas Críticas del checklist llegan a la Secretaría"]
    REQ_1795263643334["RF-09: Guardar en PostgreSQL los reportes de parada de un equipo fuera de servicio"]
    REQ_1795263643622["RF-10: Que la Inspección Técnica arranque desde el inicio de visita y no desde un selector provisorio"]
    REQ_1795480710109["RF-11: Fotos obligatorias del frente de cabina y de los cables en cada equipo en uso"]
    REQ_1795872287313["RF-12: [FIX] La lista de paradas vuelve a no traer las imágenes"]
  end
  subgraph US_1794493998373["HU-18: HU-18: Cierre, firma y envío del informe"]
    REQ_1794494002445["RF-01: Consolidación y firma en pantalla"]
    REQ_1794494002697["RNF-01: Sellado del informe"]
    REQ_1794494002926["RNF-02: Cola de sincronización del celular"]
    REQ_1795480710378["RF-02: El informe cerrado exige y sella las fotos obligatorias de cada equipo en uso"]
  end
  subgraph US_1795609150548["HU-19: HU-19: Chat interno entre operarios e ingenieros para consultas y reportes"]
    REQ_1795609195313["RF-01: RF-01: Chat interno para operarios e ingenieros con mensajes, fotos y enlaces"]
    REQ_1795778246174["RF-02: El hilo del chat muestra siempre los mensajes más nuevos y deja leer los anteriores"]
    REQ_1795778246351["RF-03: La Secretaría figura como contacto en el chat y sus mensajes privados se pueden leer y responder"]
    REQ_1795778246508["RF-04: La API del chat rechaza con un mensaje claro lo que no corresponde en vez de fallar o guardarlo"]
    REQ_1795778246661["RF-05: Las fotos del chat son livianas: se reducen antes de enviarlas y la actualización del hilo no las vuelve a bajar"]
    REQ_1795778246789["RF-06: El chat avisa en pantalla cuando un mensaje no se envió y muestra el estado real de la conexión"]
    REQ_1795778246963["RF-07: La etiqueta de edificio del chat se elige para cada mensaje y la ven todos los que lo leen"]
    REQ_1795778247124["RF-08: Detalles del chat: hora en 24 horas con el día, y Escape cierra la foto agrandada"]
    REQ_1795778247270["RF-09: El chat marca lo que no leíste: contador por conversación, en el menú y en el título de la pestaña"]
    REQ_1795778247416["RF-10: Avisos del navegador cuando llega un mensaje nuevo del chat"]
    REQ_1795876195557["RF-11: [FIX] chat-hilo.e2e-spec carga los 205 mensajes directo en el repositorio y no se pasa del tope con la máquina ocupada"]
    REQ_1795892264215["RF-12: La ECA entra al chat: sólo conversaciones privadas con la Secretaría, el Administrador y la gente de sus edificios, nunca el grupo general ni otra ECA"]
    REQ_1795892264438["RF-13: La ECA ve el Chat en su Portal: sus conversaciones privadas, sin grupo general"]
  end
  subgraph US_1797251132350["HU-20: HU-20: OBSERVACIONES Y CORRECCIONES"]
    REQ_1797251132555["RF-01: Elegir usuarios reales del sistema en Asignación de Roles de Trabajo"]
    REQ_1797251132740["RF-02: Asignar la terna al crear un consorcio y mostrar el mes actual y ECAs reales en Portal ECA"]
    REQ_1797251132824["RF-03: Permitir cargar y editar el teléfono en Usuarios y permisos"]
    REQ_1797251133007["RF-04: Ocultar en el menú lateral los portales de otros roles y reubicar el aviso flotante de alertas críticas"]
    REQ_1797253773265["RF-05: Mostrar alertas de parada con Confirmar/Rechazar en Portal Firmante y corregir visualización de firma y textos"]
    REQ_1797253773547["RF-06: Registrar aviso en Secretaría > Avisos a la ECA cuando un RT reporta un equipo Fuera de Servicio o en Reparación Urgente"]
    REQ_1797256287152["RF-07: Convertir el aviso de falla crítica en un círculo al apretar «Entendido» y mantenerlo hasta marcar la falla como solucionada"]
    REQ_1797258032370["RF-08: Ampliar los mapas de la Capital Federal a toda la provincia de Buenos Aires"]
    REQ_1797267160714["RF-09: Mostrar en formato de 24 horas y hora de Buenos Aires las fechas del informe de falla crítica"]
    REQ_1797267290872["RF-10: Señalar en «Avisos a la ECA» las fallas ya solucionadas y permitir cerrar su aviso sin enviarlo"]
    REQ_1797339907870["RF-11: [FIX] Mantener visible el campo para escribir del Chat por encima de la barra inferior en el celular"]
    REQ_1797342272462["RNF-01: La API sirve los archivos del mapa desde la carpeta del servidor, con rangos"]
    REQ_1797342616931["RNF-02: Generar los dos archivos del mapa: la provincia en línea y el paquete sin señal"]
  end
  subgraph US_1797342156015["RO-02: Preparar en el servidor la carpeta de los archivos del mapa"]
    REQ_1797342156027["RF-01: Preparar en el servidor la carpeta de los archivos del mapa"]
  end
  REQ_1791560828605 --> REQ_1791909582859
  REQ_1791909582859 --> REQ_1791910394885
  REQ_1791909582859 --> REQ_1793979090598
  REQ_1791909582859 --> REQ_1794493276677
  REQ_1791910394885 --> REQ_1794493276926
  REQ_1791910394885 --> REQ_1794493998460
  REQ_1791910394885 --> REQ_1795263643979
  REQ_1791909582859 --> REQ_1791910395002
  REQ_1791910395002 --> REQ_1791910395101
  REQ_1791910394885 --> REQ_1791910395101
  REQ_1791910395101 --> REQ_1794015939180
  REQ_1791910395101 --> REQ_1794015939447
  REQ_1791910395101 --> REQ_1794493275904
  REQ_1791910395476 --> REQ_1794582637611
  REQ_1794015939180 --> REQ_1795258625857
  REQ_1794582637611 --> REQ_1795258625857
  REQ_1791910395002 --> REQ_1791910395389
  REQ_1791910395389 --> REQ_1791910395476
  REQ_1791910395476 --> REQ_1794582638375
  REQ_1791910395476 --> REQ_1794582638528
  REQ_1791910395389 --> REQ_1791910395565
  REQ_1791910395565 --> REQ_1791910395676
  REQ_1791910395476 --> REQ_1791910395676
  REQ_1791910396167 --> REQ_1791910396411
  REQ_1791910396411 --> REQ_1791910396553
  REQ_1791910396411 --> REQ_1794493274550
  REQ_1794493274550 --> REQ_1794493274814
  REQ_1794493274550 --> REQ_1794493275052
  REQ_1795263641124 --> REQ_1795263641766
  REQ_1795011668144 --> REQ_1795263641766
  REQ_1791910395565 --> REQ_1791910395756
  REQ_1791910395756 --> REQ_1791910395872
  REQ_1791910395676 --> REQ_1791910395872
  REQ_1791910395756 --> REQ_1794013110546
  REQ_1794013110546 --> REQ_1794493275499
  REQ_1794013110546 --> REQ_1794493275712
  REQ_1794494000129 --> REQ_1794494000358
  REQ_1794493275712 --> REQ_1794494000358
  REQ_1791910395002 --> REQ_1791910395959
  REQ_1791910395959 --> REQ_1791910396039
  REQ_1791910396039 --> REQ_1794493276116
  REQ_1795010603476 --> REQ_1795263641124
  REQ_1795258625857 --> REQ_1795263641124
  REQ_1795263641124 --> REQ_1795263641491
  REQ_1795266849123 --> REQ_1795263641491
  REQ_1795263641124 --> REQ_1795266849123
  REQ_1794494002445 --> REQ_1795266849123
  REQ_1795258625857 --> REQ_1795266849123
  REQ_1795480710109 --> REQ_1795266849123
  REQ_1795480710378 --> REQ_1795266849123
  REQ_1795480710843 --> REQ_1795266849123
  REQ_1795266849123 --> REQ_1795527710974
  REQ_1795879393954 --> REQ_1796068672996
  REQ_1796069211848 --> REQ_1796068672996
  REQ_1791910395959 --> REQ_1791910396167
  REQ_1791910396167 --> REQ_1791910396255
  REQ_1791910396255 --> REQ_1791910396649
  REQ_1791910396553 --> REQ_1791910396649
  REQ_1791910396649 --> REQ_1791910396729
  REQ_1791910396729 --> REQ_1793980587652
  REQ_1793980587652 --> REQ_1794493276394
  REQ_1791910396729 --> REQ_1794582638119
  REQ_1794494000869 --> REQ_1795527711177
  REQ_1795263643334 --> REQ_1795527711177
  REQ_1794493275052 --> REQ_1795527711177
  REQ_1791910396649 --> REQ_1795527711177
  REQ_1791910396729 --> REQ_1795527711177
  REQ_1793980587652 --> REQ_1795527711177
  REQ_1795008148136 --> REQ_1795527711177
  REQ_1795872287313 --> REQ_1795876195799
  REQ_1791910396553 --> REQ_1794493273993
  REQ_1794493273993 --> REQ_1794493274385
  REQ_1794493273993 --> REQ_1795263642081
  REQ_1794493274385 --> REQ_1795263642081
  REQ_1795778246963 --> REQ_1795872286993
  REQ_1795872286993 --> REQ_1795872287077
  REQ_1795892264624 --> REQ_1795872287077
  REQ_1795872287077 --> REQ_1795872287159
  REQ_1795872287077 --> REQ_1795872287233
  REQ_1795872287159 --> REQ_1795872287233
  REQ_1795872286993 --> REQ_1795892264624
  REQ_1795892264215 --> REQ_1795892264624
  REQ_1794486918351 --> REQ_1794488168014
  REQ_1791560828605 --> REQ_1794493998753
  REQ_1794493998753 --> REQ_1794493998996
  REQ_1794493998753 --> REQ_1794493999191
  REQ_1794493998753 --> REQ_1794493999440
  REQ_1791909582859 --> REQ_1794493999440
  REQ_1794493999440 --> REQ_1794493999670
  REQ_1791910395002 --> REQ_1794493999670
  REQ_1794493998753 --> REQ_1794500686999
  REQ_1794500686999 --> REQ_1794500687294
  REQ_1794493999670 --> REQ_1794500687294
  REQ_1794493998996 --> REQ_1794493999840
  REQ_1794493999670 --> REQ_1794493999840
  REQ_1794493998460 --> REQ_1794493999840
  REQ_1794493276926 --> REQ_1794493999840
  REQ_1794493999840 --> REQ_1794494000129
  REQ_1795097971049 --> REQ_1795097971265
  REQ_1795097971265 --> REQ_1795097971367
  REQ_1791560828605 --> REQ_1794494000545
  REQ_1794493274550 --> REQ_1794494000545
  REQ_1794494000129 --> REQ_1794494000700
  REQ_1794494000545 --> REQ_1794494000700
  REQ_1794493998460 --> REQ_1794494000700
  REQ_1794494000700 --> REQ_1794494000869
  REQ_1794493275052 --> REQ_1794494000869
  REQ_1794494000545 --> REQ_1794494001043
  REQ_1794494000700 --> REQ_1794494001043
  REQ_1794494001043 --> REQ_1794494001295
  REQ_1794494001043 --> REQ_1794494001529
  REQ_1794494001295 --> REQ_1794494001529
  REQ_1794494001043 --> REQ_1794494001754
  REQ_1794493998460 --> REQ_1794494001754
  REQ_1794494001043 --> REQ_1794494001967
  REQ_1794494001295 --> REQ_1794494001967
  REQ_1794494001043 --> REQ_1794494002220
  REQ_1794493274814 --> REQ_1794494002220
  REQ_1795263641124 --> REQ_1795263643334
  REQ_1794494000869 --> REQ_1795263643334
  REQ_1794494000700 --> REQ_1795263643622
  REQ_1794494001754 --> REQ_1794494002445
  REQ_1794494000869 --> REQ_1794494002445
  REQ_1794494002445 --> REQ_1794494002697
  REQ_1794494002445 --> REQ_1794494002926
  REQ_1794494001967 --> REQ_1794494002926
  REQ_1795480710109 --> REQ_1795480710378
  REQ_1795778246351 --> REQ_1795778246508
  REQ_1795778246508 --> REQ_1795778246661
  REQ_1795778246174 --> REQ_1795778247270
  REQ_1795778246351 --> REQ_1795778247270
  REQ_1795778247270 --> REQ_1795778247416
  REQ_1795778246963 --> REQ_1795892264215
  REQ_1795892264215 --> REQ_1795892264438
  REQ_1797251132555 --> REQ_1797251132740
  REQ_1797251132555 --> REQ_1797251132824
  REQ_1797251132740 --> REQ_1797251133007
  REQ_1797251132740 --> REQ_1797253773265
  REQ_1797253773265 --> REQ_1797253773547
  REQ_1797251133007 --> REQ_1797256287152
  REQ_1795097971049 --> REQ_1797258032370
  REQ_1797342156027 --> REQ_1797258032370
  REQ_1797342272462 --> REQ_1797258032370
  REQ_1797342616931 --> REQ_1797258032370
  REQ_1797256287152 --> REQ_1797267160714
  REQ_1797256287152 --> REQ_1797267290872
```