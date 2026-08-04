# plantilla-node — template de API Express

> Si estás trabajando aquí con Claude Code (u otra IA compatible con
> Agent Skills), lee primero `.claude/skills/plantilla-node/SKILL.md` —
> documenta la arquitectura, las convenciones y el procedimiento para
> generar un proyecto nuevo a partir de esta plantilla.
>
> **¿Primera vez con esto?** Leé `INSTRUCTIVO.md` — es una guía paso a
> paso pensada para aprender, con ejemplos que podés probar vos mismo.

Estructura pensada para crecer sin reescribir nada:

```
src/
├── config/      # lectura de env vars (env.js) + pool de conexión a DB (db.js)
├── controllers/ # lógica de cada endpoint (siempre envuelta en asyncHandler)
├── routes/      # definición de rutas por recurso + agregador en index.js
├── middlewares/ # requestLogger, notFoundHandler, errorHandler, csrf
├── utils/       # AppError, asyncHandler, logger
├── app.js       # arma la app de Express (middlewares + rutas)
└── server.js    # crea el server HTTP, maneja señales, errores globales y cierra el pool de DB
```

## Manejo de errores

- **`asyncHandler`**: envuelve cada controlador async; cualquier rechazo de
  promesa se reenvía a `next(err)` en vez de perderse.
- **`AppError`**: error "operacional" (validación, 404, etc.) con
  `statusCode` propio — su mensaje SÍ se devuelve al cliente.
- **`errorHandler`**: middleware final; loguea todo con `pino` y responde
  JSON. Un error no operacional (bug real) nunca expone su mensaje/stack en
  producción.
- **`server.js`**: captura `unhandledRejection` y `uncaughtException` para
  que un error fuera del ciclo request/response no tumbe el proceso sin
  dejar rastro; en `uncaughtException` cierra el servidor de forma
  controlada en vez de seguir en un estado inconsistente.
- Prueba el flujo completo con `GET /error-demo`: responde `400` en JSON, el
  proceso sigue vivo.

## CSRF (double submit cookie)

`src/middlewares/csrf.js` usa [`csrf-csrf`](https://github.com/Psifi-Solutions/csrf-csrf)
con el patrón "double submit cookie": el servidor pone el token en una
cookie `httpOnly` (que JS del navegador no puede leer) y el cliente debe
reenviar ese mismo valor en el header `X-CSRF-Token`. Un sitio atacante
puede lograr que el navegador mande la cookie, pero no puede leerla para
copiarla al header, así que la petición se rechaza con `403`.

Flujo para cualquier POST/PUT/PATCH/DELETE:

```bash
# 1) pedir un token (esto también pone la cookie httpOnly)
curl -c cookies.txt http://localhost:3010/csrf-token
# -> {"csrfToken":"..."}

# 2) reenviar ese token en el header, con la misma cookie
curl -b cookies.txt -H "X-CSRF-Token: <csrfToken>" -X POST http://localhost:3010/csrf-demo
# -> {"message":"Token CSRF válido, petición aceptada"}

# sin token o con uno incorrecto: 403
curl -b cookies.txt -X POST http://localhost:3010/csrf-demo
```

Las rutas `GET` (incluida `/csrf-token`) no requieren el header — solo se
valida en métodos que cambian estado. Para proteger una ruta propia, monta
`csrfProtection` como middleware en esa ruta (ver `csrf.routes.js`).

Desde un navegador: la petición del front necesita `credentials: 'include'`
(o `withCredentials: true` en axios) para que la cookie viaje, y
`CORS_ORIGIN` en `.env` debe ser el origen exacto del front (no `*`, los
navegadores no permiten cookies con CORS wildcard).

## Validación de datos (zod)

- **`src/config/env.js`**: valida todas las variables de entorno con un
  schema de `zod` al arrancar. Si falta algo obligatorio o un valor tiene
  el tipo equivocado (ej. `PORT=abc`), el proceso se detiene de inmediato
  con un mensaje claro por variable, en vez de arrancar "a medias" y fallar
  después de forma confusa. Además, si `NODE_ENV=production`, exige
  explícitamente `CSRF_SECRET` (no el valor de desarrollo por defecto) y
  `DB_PASSWORD` — sin esto, no arranca.
- **`src/middlewares/validate.js`**: valida `req.body`/`query`/`params`
  contra un schema de `zod`, y deja el resultado ya parseado en
  `req.validated[source]` (no en `req[source]`: `req.query` es un getter
  sin setter en Express 4, reasignarlo se ignora en silencio). Si la
  validación falla, responde `400` con el detalle de cada campo, sin que el
  controlador tenga que validar nada a mano.
- **Ejemplo de referencia**: `GET /db-echo` exige un `value` no vacío
  (`db.routes.js` + `db.controller.js`):
  ```bash
  curl http://localhost:3010/db-echo
  # -> 400 {"error":{"message":"Datos de entrada inválidos","details":[{"field":"value","message":"Required"}]}}
  curl "http://localhost:3010/db-echo?value=hola"
  # -> 200 {"value":"hola"} (o 503 si la base de datos no está disponible)
  ```
  Para una ruta nueva: define un schema de `zod`, móntalo con
  `validate(schema, "body" | "query" | "params")` antes del controlador, y
  lee `req.validated.<source>` en vez de `req.<source>`.

## Base de datos (SQL Server / `mssql`)

`src/config/db.js` mantiene un **pool de conexiones compartido** (nunca una
`ConnectionPool` nueva por request — eso agotaría las conexiones del
servidor bajo carga), y la conexión es **perezosa**: se abre recién en el
primer query, no al arrancar el proceso. Así el server levanta y responde
`/health` aunque la base de datos todavía no esté disponible — mismo
principio de "nada tumba el proceso" que el resto de la plantilla.

```js
const { sql, getPool } = require("../config/db");

exports.getAlgo = asyncHandler(async (req, res) => {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.Int, req.params.id) // SIEMPRE .input(), nunca template
    .query("SELECT * FROM Tabla WHERE Id = @id"); // strings con el valor del cliente
  res.json(result.recordset);
});
```

Concatenar un valor del cliente directo en el string de la query es
inyección SQL — `db.controller.js` (`GET /db-echo`) tiene el patrón
completo de referencia. Si un query falla (DB caída, timeout), no dejes que
el error crudo llegue al cliente: envuélvelo y lanza `AppError(mensaje,
503)`, como en `GET /db-health`.

**Dónde vive la base de datos** — `DB_SERVER` cambia según cómo corras
`plantilla-node`:

| Cómo corre plantilla-node  | `DB_SERVER` correcto                       | Por qué                                                                                                                                       |
| -------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` (sin Docker) | `localhost` (valor en `.env`)              | El proceso corre directo en tu máquina; `databases/mssql` publica el puerto 1433 en `localhost`.                                              |
| `docker compose up`        | `mssql` (override en `docker-compose.yml`) | Dentro del contenedor, `localhost` es el propio contenedor, no el host — hay que usar el nombre del contenedor `mssql` en la red `dockerlab`. |

Requiere el contenedor `databases/mssql` levantado (`docker network create
dockerlab` una vez, luego `docker compose up -d` en esa carpeta), o
cualquier SQL Server accesible con esas credenciales — incluyendo una
instancia nativa de Windows si ya tienes una (ajusta usuario/password en
`.env` según corresponda).

```bash
curl http://localhost:3010/db-health
# -> {"db":"ok","serverTime":"...","version":"Microsoft SQL Server 2022..."}
curl "http://localhost:3010/db-echo?value=hola"
# -> {"value":"hola"}
```

## Tests

[Vitest](https://vitest.dev/) + [Supertest](https://github.com/ladjs/supertest)
contra `app.js` directamente (sin levantar puerto real, sin depender de
`server.js`):

```bash
npm test           # corre la suite una vez
npm run test:watch # re-corre en cada guardado
```

`test/` ya cubre el patrón `asyncHandler`/`AppError`/`errorHandler`
(`health.test.js`), el flujo CSRF completo (`csrf.test.js`), el middleware
`validate()` de forma aislada (`validate.test.js`) y el fail-fast de
`env.js` en producción (`env.test.js`) — son la referencia a copiar para
tests nuevos.

`/db-health` y `/db-echo` **no** tienen test automático a propósito:
dependen de `databases/mssql` levantado, y un test atado a infraestructura
externa es lento y frágil para correr en cada cambio. Se siguen probando a
mano (ver arriba); `validate.test.js` ya cubre su capa de validación sin
necesitar la base de datos.

## Calidad de código

```bash
npm run lint          # ESLint (eslint.config.js)
npm run format        # Prettier --write
npm run format:check  # Prettier --check (lo que corre CI)
```

`husky` + `lint-staged` corren `eslint --fix` + `prettier --write` sobre lo
staged en cada commit (`npm install` deja el hook activo solo con correr
`npm run prepare`, que ya se ejecuta automático como parte de `npm
install`). `.github/workflows/ci.yml` corre lint, format check y tests en
cada push/PR a `main`; `.github/dependabot.yml` avisa de dependencias
desactualizadas (npm, Docker base image, GitHub Actions) cada semana.

## Seguridad y rendimiento

Esta plantilla parte de una base activa por defecto, no opcional:

- **Seguridad**: `helmet()` (cabeceras HTTP seguras), CORS con origen
  explícito + `credentials`, CSRF (ver arriba), `express-rate-limit`,
  `app.disable("x-powered-by")`, secretos solo por variables de entorno,
  queries a la base de datos siempre parametrizadas (`.input()`, nunca
  concatenar el valor del cliente en el SQL).
- **Rendimiento**: `compression()` para las respuestas, `app.set("trust proxy", 1)`
  para que el rate-limit y los logs vean la IP real del cliente detrás del
  proxy del laboratorio (o cualquier balanceador en producción), logging
  estructurado con `pino` en vez de `console.log`, pool de conexión a la
  base de datos compartido y perezoso (nunca una conexión nueva por
  request).

Cualquier endpoint nuevo debe mantener este mismo nivel: validar su input,
paginar si devuelve colecciones, y no bloquear el event loop con trabajo
síncrono pesado.

## Uso

```bash
docker compose up -d --build
curl http://localhost:3010/health
curl http://localhost:3010/error-demo
```

Para un proyecto real: agrega carpetas `resource.controller.js` /
`resource.routes.js` siguiendo el mismo patrón que `health.*`, y móntalas en
`src/routes/index.js`.
