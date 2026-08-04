---
name: plantilla-node
description: Usar al crear un proyecto nuevo a partir de esta plantilla de API Express, o al extender rutas/controladores/conexión a base de datos dentro de un proyecto que ya nace de ella. Explica la estructura de carpetas, el patrón de manejo de errores (asyncHandler + AppError + errorHandler), la protección CSRF (double-submit cookie), la conexión a SQL Server con el paquete mssql (pool compartido, queries parametrizadas) y el procedimiento paso a paso para clonar esta plantilla en un proyecto nuevo. Toda esta plantilla se rige por seguridad básica y rendimiento máximo — no son opcionales.
---

# plantilla-node — cómo trabajar con esta plantilla

## Qué es esto

Un template de API Express (Node.js, CommonJS) pensado para arrancar un
backend nuevo sin tener que reconstruir desde cero: manejo de errores
centralizado (nada tumba el proceso), CSRF, seguridad HTTP básica (helmet,
CORS, rate limit), logging estructurado y healthcheck de Docker ya
resueltos. No es una app de ejemplo para "ver cómo se ve" — es el punto de
partida real de un proyecto.

Convive dentro de `DockerLab/projects/`, un laboratorio de contenedores
Docker independientes conectados por una red compartida llamada
`dockerlab` (ver `../../../README.md` en la raíz de `DockerLab` para el
panorama completo del laboratorio). Cada carpeta de `projects/` es un
servicio Docker autónomo con su propio `docker-compose.yml`.

## Principios no negociables

Cualquier código que se agregue a un proyecto nacido de esta plantilla —
lo escriba una IA o una persona— tiene que regirse por esto, no es
opcional ni negociable por conveniencia:

**Seguridad básica**

- Todo input externo (body, query, params, headers) se valida antes de
  usarse — con un schema de `zod` montado vía `validate()` (ver más abajo),
  nunca a mano dentro del controlador. Nunca se concatena directo en una
  query, un comando de shell o un `eval`. Con `mssql`, SIEMPRE
  `.input("nombre", sql.Tipo, valor)` + `@nombre` en el SQL — nunca un
  template string armando la query con un valor que vino del cliente (ver
  `db.controller.js` → `GET /db-echo`).
- Todo secreto (claves, tokens, passwords) vive en `.env`, nunca hardcodeado
  en el código ni commiteado. `CSRF_SECRET`, credenciales de DB, API keys de
  terceros: mismo criterio.
- Toda ruta que mute estado (POST/PUT/PATCH/DELETE) queda protegida por
  `csrfProtection` si el cliente es un navegador con cookies, y por
  autenticación/autorización explícita si expone datos privados.
- No agregues dependencias sin revisar que sigan mantenidas; menos
  dependencias = menos superficie de ataque.
- Mantén `helmet()`, `cors()` con origen explícito y `rateLimit()`
  activos — no los quites "para probar más rápido" y los dejes así.

**Rendimiento máximo**

- Nada de operaciones síncronas/bloqueantes pesadas en el hilo principal de
  Node dentro de un request handler (evita `fs.*Sync`, loops CPU-intensivos
  sin dividir el trabajo); si hace falta, usa un worker o una cola.
- Toda consulta a una base de datos que devuelva colecciones debe paginarse
  — nunca `SELECT *` sin `TOP`/paginación.
- Usa **siempre** `getPool()` de `src/config/db.js` — nunca
  `new sql.ConnectionPool(...).connect()` dentro de un controlador. Un pool
  nuevo por request agota las conexiones disponibles del servidor bajo
  carga; el pool compartido y perezoso ya resuelve esto.
- `compression()` y `trust proxy` ya están activos: no los quites. Si
  agregas cache (Redis, in-memory), documenta el TTL y la política de
  invalidación.
- Antes de agregar una dependencia nueva, revisa su peso — este template
  arranca deliberadamente liviano.

## Estructura y qué hace cada pieza

```
src/
├── config/
│   ├── env.js            # única fuente de verdad para variables de entorno, validada con zod
│   └── db.js              # pool de conexión mssql (compartido, perezoso) + cierre
├── controllers/          # lógica de cada endpoint (siempre envuelta en asyncHandler)
├── routes/                # un archivo de rutas por recurso + agregador en index.js
├── middlewares/
│   ├── requestLogger.js   # loguea cada request con pino (método, url, status, ms)
│   ├── notFoundHandler.js # convierte cualquier ruta no encontrada en un AppError 404
│   ├── errorHandler.js    # ÚLTIMO middleware: responde JSON, nunca tumba el proceso
│   ├── validate.js        # valida body/query/params contra un schema zod → req.validated
│   └── csrf.js            # doubleCsrfProtection + generateCsrfToken (ver abajo)
├── utils/
│   ├── AppError.js        # error "operacional" con statusCode propio
│   ├── asyncHandler.js    # envuelve controladores async, reenvía rechazos a next(err)
│   └── logger.js          # instancia de pino
├── app.js                 # arma la app: helmet, cors, cookies, rate-limit, rutas, errores
└── server.js               # crea el HTTP server, maneja señales y errores globales
```

**Regla de oro de este template**: todo controlador async se declara con
`asyncHandler(async (req, res) => { ... })`, y cualquier error "esperado"
(validación, 404, permisos, CSRF inválido) se lanza como
`throw new AppError(mensaje, statusCode)`. Nunca uses `try/catch` +
`res.status(500).json(...)` a mano en un controlador — el `errorHandler`
central ya hace eso de forma consistente, y saber que TODO pasa por ahí es
lo que garantiza que ningún error individual pueda tumbar el servidor.

`notFoundHandler` y `errorHandler` van montados en `app.js` **al final, y
en ese orden** — si agregas rutas nuevas, siempre antes de esas dos líneas.

## Validación con zod

Dos usos distintos, mismo paquete:

1. **`src/config/env.js`**: schema de `zod` para todas las variables de
   entorno, validado una sola vez al arrancar (`safeParse`). Si falta algo
   obligatorio o el tipo no coincide, el proceso hace `process.exit(1)` con
   un mensaje por variable — nunca arranca "a medias". Si
   `NODE_ENV=production`, exige además `CSRF_SECRET` real (no el default de
   desarrollo) y `DB_PASSWORD` no vacío.
2. **`src/middlewares/validate.js`**: `validate(schema, "body"|"query"|"params")`
   valida esa parte de la request y deja el resultado parseado en
   `req.validated[source]`. **No leas `req.query`/`req.body` directamente
   después de validar** — usa `req.validated.query`/`req.validated.body`;
   el controlador `getEcho` (`db.controller.js`) es la referencia. Un error
   de validación se traduce a `AppError(400)` con el detalle de cada campo,
   nunca deja pasar el `ZodError` crudo.

Para cualquier endpoint nuevo que reciba datos del cliente: define el
schema en el archivo de rutas (junto a la ruta que lo usa, como
`db.routes.js` → `echoQuerySchema`), móntalo con `validate(...)` antes del
controlador, y el controlador asume que el dato ya es válido.

## CSRF (double-submit cookie)

`src/middlewares/csrf.js` usa la librería `csrf-csrf`. Flujo:

1. El cliente pide `GET /csrf-token` → responde `{ csrfToken }` y pone una
   cookie `httpOnly` llamada `csrf_token`.
2. En cualquier POST/PUT/PATCH/DELETE protegido, el cliente debe reenviar
   ese mismo valor en el header `X-CSRF-Token`.
3. Si falta o no coincide con la cookie: `403` vía `AppError` (no rompe el
   proceso, se ve igual que cualquier otro error operacional).

Para proteger una ruta nueva, monta `csrfProtection` como middleware de esa
ruta (ver `src/routes/csrf.routes.js` → `POST /csrf-demo` como ejemplo).
**No lo apliques a rutas GET** (no hace falta, `csrf-csrf` ya ignora
`GET/HEAD/OPTIONS` por defecto).

Si el frontend es `plantilla-react` (o cualquier SPA en otro puerto/origen):
`CORS_ORIGIN` en `.env` debe ser el origen exacto del front (nunca `*`, los
navegadores no mandan cookies con CORS wildcard), y el front debe llamar con
`credentials: 'include'` (fetch) o `withCredentials: true` (axios).

## Base de datos: SQL Server (`mssql`)

`src/config/db.js` expone `getPool()` (pool compartido, se conecta recién
en el primer query — no al arrancar, para que el server pueda levantar
aunque la DB no esté disponible todavía) y `closePool()` (llamado desde
`server.js` en el shutdown). `db.controller.js` tiene dos ejemplos:
`GET /db-health` (conectividad, sin input de usuario) y `GET /db-echo`
(patrón de query parametrizada con `.input()`, referencia para cualquier
endpoint nuevo que reciba datos del cliente).

**`DB_SERVER` depende de cómo corre plantilla-node, no es el mismo valor
siempre**:

- `npm run dev` (sin Docker) → `DB_SERVER=localhost` (valor en `.env`),
  porque el proceso corre directo en la máquina y `databases/mssql` publica
  su puerto 1433 en el host.
- `docker compose up` → `DB_SERVER=mssql` (override en
  `docker-compose.yml`, sección `environment:`), porque dentro del
  contenedor `localhost` es el propio contenedor de plantilla-node, no el
  de la base de datos — hay que usar el nombre del contenedor `mssql` en
  la red `dockerlab`.

Esto es el mismo tipo de bug (silencioso, sin pista obvia) que ya pasó una
vez con `connect-src` en plantilla-react: si mueves esta plantilla a un
proyecto standalone (fuera del laboratorio) y agregas tu propia base de
datos, revisa que `DB_SERVER` apunte a donde el proceso _realmente_ pueda
alcanzarla, no a donde "debería" estar.

Base de datos disponible en el laboratorio: `databases/mssql/` (SQL Server
2022 Developer, puerto 1433, ver `../../../README.md`).

## Tests

`Vitest` + `Supertest` contra `app.js` directamente (nunca `server.js`: no
hace falta un puerto real levantado). `npm test` corre la suite,
`npm run test:watch` la re-corre en cada guardado.

- Al agregar un endpoint nuevo, agregá su test en `test/<recurso>.test.js`
  siguiendo `test/health.test.js` (patrón `asyncHandler`/`AppError`) o
  `test/validate.test.js` (schema de `zod` aislado, sin depender de un
  endpoint real) según corresponda.
- Si el endpoint usa `validate()`, cubrí al menos un caso inválido (400 con
  el detalle esperado en `error.details`) y uno válido leyendo
  `req.validated`, no `req.<source>`.
- Si el endpoint depende de `databases/mssql` (usa `getPool()`), **no** le
  agregues test automático contra la ruta real — es infraestructura externa,
  lento y frágil en CI. Testeá el schema de validación de forma aislada
  (como `test/validate.test.js`) y probá la conectividad a mano.
- `test/env.test.js` es el único que mockea `process.exit`/`console.error`
  (`env.js` los llama en el top-level del módulo al fallar la validación) —
  copiá ese patrón si necesitás testear otro código que también corte el
  proceso.

## Procedimiento: crear un proyecto nuevo a partir de esta plantilla

1. **Copiar la carpeta completa** a la ubicación del proyecto nuevo (fuera
   de `DockerLab/projects/` si ya no es parte del laboratorio, o con otro
   nombre dentro si sigue siéndolo).
2. **Renombrar identidad del proyecto** en estos archivos:
   - `package.json` → campos `"name"`, `"author"`, `"repository"` (o
     borralo si el proyecto nuevo no tiene repo todavía)
   - `LICENSE` → nombre del titular del copyright, si corresponde a otra
     persona/organización
   - `docker-compose.yml` → clave del servicio y `container_name`
   - `README.md` → título
   - `src/server.js` (mensaje de log al arrancar) y
     `src/controllers/health.controller.js` (mensaje "Hello from...") si
     quieres que dejen de decir "plantilla-node"
3. **Generar un `CSRF_SECRET` nuevo y real** en `.env` — el valor por
   defecto (`dev_csrf_secret_change_me_in_production`) es solo para
   desarrollo local; en cualquier entorno compartido, cualquiera que lo
   conozca puede forjar tokens CSRF válidos.
4. **Ajustar `.env`**: `PORT`, `CORS_ORIGIN` (el origen real del frontend
   que va a consumir esta API), `RATE_LIMIT_MAX` según el tráfico esperado,
   y `DB_*` con las credenciales reales de tu SQL Server (nunca dejes
   `DB_PASSWORD` con el valor de desarrollo).
5. **Regenerar el lockfile** después de cambiar dependencias:
   `npm install --no-audit --no-fund` (en el host; ver nota de entorno más
   abajo sobre por qué `--no-audit`).
6. **Agregar un recurso nuevo** siguiendo el patrón de `health.*`:
   - `src/controllers/recurso.controller.js` con handlers envueltos en
     `asyncHandler`
   - `src/routes/recurso.routes.js` con el `Router` de ese recurso
   - Montarlo en `src/routes/index.js`: `router.use("/", recursoRoutes);`
   - Si el recurso tiene endpoints que mutan estado, añade `csrfProtection`
     como middleware de esas rutas específicas.
7. **Probar local**: `npm run dev` (usa `node --watch`, recarga sola).
   `npm run lint && npm test` antes de dar por terminado cualquier cambio
   — el pre-commit de `husky`/`lint-staged` ya corre lint+format sobre lo
   staged, pero los tests no (correlos vos, o dejalos al CI).
8. **Probar en Docker**: `docker compose up -d --build`, luego
   `curl http://localhost:<PORT>/health`.
   Requiere la red compartida creada una vez:
   `docker network create dockerlab` (si el proyecto sigue conectado al
   laboratorio; si es un proyecto standalone, puedes quitar la sección
   `networks:` externa del `docker-compose.yml`).

## Nota de entorno importante

En este entorno de Docker Desktop, `npm install`/`npm ci` **sin** la flag
`--no-audit` se cuelga indefinidamente (la llamada de auditoría de
seguridad de npm nunca recibe respuesta de red dentro del contenedor de
build). El `Dockerfile` ya usa `npm ci --omit=dev --no-audit --no-fund` —
si regeneras el lockfile o cambias el Dockerfile, mantén esa flag.

## Qué NO hacer

- No quitar `asyncHandler` de un controlador async "porque total no lanza
  errores" — si algún día lanza uno, tumbaría el proceso sin pasar por el
  error handler.
- No usar `res.json()` de errores manualmente en un controlador; lanza un
  `AppError` y deja que `errorHandler` responda.
- No cambiar `CORS_ORIGIN` a `*` si vas a usar cookies (CSRF, sesiones) —
  los navegadores lo bloquean.
- No commitear el `.env` real (ya está en `.gitignore`); solo
  `.env.example`.
- No crear un `ConnectionPool` nuevo dentro de un controlador — usa
  siempre `getPool()`.
- No armar una query con template strings usando un valor del cliente —
  siempre `.input()` + `@parametro`.
- No validar un input a mano dentro de un controlador (`if (!req.body.x)`)
  — usa `validate(schema, source)` con un schema de `zod` y lee
  `req.validated.<source>`.
- No reasignar `req.query` dentro de un middleware esperando que el
  cambio se propague — es un getter sin setter en Express 4, se ignora en
  silencio. Usa `req.validated`.
