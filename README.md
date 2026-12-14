# mant_asc — Inspecciones de Ascensores (CABA)

Monorepo del sistema de inspecciones: PWA para el RT en calle, portal web y API.

| Carpeta | Qué es | Tecnología |
|---|---|---|
| `apps/web` | App web instalable (PWA), funciona sin conexión | React + Vite + vite-plugin-pwa |
| `apps/api` | API REST, todas las rutas bajo `/api` | NestJS (Node.js) |
| `docker-compose.yml` | Base de datos de desarrollo | PostgreSQL 16 + PostGIS 3.4 |

## Requisitos

- Node.js 22 o superior y npm
- Docker Desktop (abierto)
- mkcert — Windows: `winget install FiloSottile.mkcert`

## Primera vez

```bash
npm install
cp .env.example .env      # valores de desarrollo
npm run certs             # certificado HTTPS para https://localhost:8050
mkcert -install           # una sola vez por máquina: hace que el navegador confíe en el certificado
```

## Día a día

```bash
npm run db:up    # levanta PostgreSQL + PostGIS (puerto 5433, sólo local)
npm run dev      # API en :3050 y web en https://localhost:8050 (redirige /api a la API)
```

Abrir https://localhost:8050 → muestra el estado de la API, la base y el service worker.

## Pruebas

```bash
npm run verify     # tipos + tests de API (Jest) y web (Vitest)
npm run test:int   # integración contra la base real (requiere npm run db:up)
```

## Probar en un celular Android

Cómo abrir la app desde el Chrome de un Android, instalarla y probarla sin conexión (cable USB con
`adb reverse`, certificado de mkcert en el celular, o por Wi-Fi): [docs/android/INSTALAR-Y-PROBAR-EN-ANDROID.md](docs/android/INSTALAR-Y-PROBAR-EN-ANDROID.md).
El mapa de CABA viene en el repositorio (`apps/web/public/mapa/caba.pmtiles`, 10,7 MB): no hace falta generarlo. Para actualizarlo: `npm run mapa:generar` (~1 minuto, necesita Internet) y subir el archivo nuevo.

## CORS (sólo desarrollo)

Los Tests de "Verificación en vivo" de Scrum Master AI los corre el navegador desde
`https://scrum.nuestrocamino.cloud`. Para que pueda leer las respuestas, la API autoriza
**ese origen y ningún otro** (`CORS_ORIGINS` en `.env`). Con `NODE_ENV=production` CORS
queda deshabilitado aunque la variable esté cargada. Nunca se usa `*`.

## Entregas y pruebas por tarea

Cada tarea deja su entrega en `docs/pruebas/<historia>/`: documento, script y guía con capturas.

## Decisiones

Las decisiones de producto y de alcance que cambian el rumbo se registran en `docs/decisiones/<fecha>-<tema>/`, con qué se decidió, por qué y qué tarjetas salen de eso.

- [28/11/2026 · Se retira WhatsApp: los avisos van por el chat interno](docs/decisiones/2026-11-28-retiro-de-whatsapp/README.md)
- [28/11/2026 · La ECA entra al chat interno, sólo en privado](docs/decisiones/2026-11-28-eca-en-el-chat/README.md)

<!-- scrum-master-ai:start -->
## Trabajar con Scrum Master AI

Este repo reporta avance a una instancia de Scrum Master AI. Para empezar, decile a
tu asistente de IA (Claude Code u otro) algo como:

> Leé la documentación de este proyecto.

Va a encontrar las instrucciones en `scrumDocs/EMPEZA-ACA-SEGUN-TU-ROL.md` y lo primero que te va
a pedir es tu **API key** de Scrum Master AI, para identificarte según tu rol (te la
genera tu Project Manager desde "Usuarios Activos"). Con eso ya puede empezar a
trabajar de forma interactiva contra la app -- no hace falta memorizar ningún
comando.
<!-- scrum-master-ai:end -->