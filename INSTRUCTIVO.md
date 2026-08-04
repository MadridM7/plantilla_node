# Instructivo: cómo usar y entender `plantilla-node`

Esta guía es distinta al `README.md` (referencia rápida) y al
`.claude/skills/plantilla-node/SKILL.md` (instrucciones para una IA). Acá
el objetivo es que entiendas **qué hace cada pieza y por qué existe**,
paso a paso, aunque sea la primera vez que ves un proyecto así.

---

## 1. ¿Qué es esto?

Un servidor de API hecho con [Express](https://expressjs.com/) (el
framework web más usado en Node.js). Cuando alguien visita una URL como
`http://localhost:3010/health`, este programa es el que responde.

A diferencia de un "hola mundo" de Express (que sería 10 líneas), esta
plantilla ya trae resuelto lo que **todo** proyecto real necesita tarde o
temprano:

- Que un error en una petición no tumbe el servidor entero.
- Protección contra ataques comunes (CSRF, cabeceras inseguras).
- Conexión a una base de datos hecha de forma segura y eficiente.
- Registro (logging) de lo que va pasando.

La idea es que copies esta carpeta como punto de partida de un proyecto
real, en vez de empezar de cero cada vez.

---

## 2. Antes de empezar

Necesitás **una** de estas dos cosas (no las dos):

- **Docker Desktop** instalado y corriendo, o
- **Node.js** instalado en tu PC (versión 24 o superior — la LTS actual;
  ver `.nvmrc`).

Con Docker no necesitás instalar Node vos mismo — todo corre adentro del
contenedor. Sin Docker, usás el Node de tu sistema directamente. Las dos
formas funcionan igual (más abajo explico las diferencias que sí importan).

---

## 3. Cómo arrancarlo

### Opción A — con Docker (recomendado si ya tenés el laboratorio armado)

```powershell
# una sola vez, si no existe todavía:
docker network create dockerlab

cd DockerLab\projects\plantilla-node
docker compose up -d --build
```

Esto construye la imagen (instala las dependencias adentro del
contenedor) y arranca el servidor en `http://localhost:3010`.

```powershell
curl http://localhost:3010/health
# {"status":"ok","uptime":12.3}
```

Para bajarlo: `docker compose down` (desde esa misma carpeta).

### Opción B — sin Docker (para desarrollar con recarga automática)

```powershell
cd DockerLab\projects\plantilla-node
npm install --no-audit --no-fund
npm run dev
```

`npm run dev` usa `node --watch`, así que cada vez que guardás un archivo,
el servidor se reinicia solo. Ideal mientras estás escribiendo código.

### ¿Cuál elijo?

- Mientras **programás** (agregando rutas, probando cosas): `npm run dev`,
  más rápido de iterar.
- Para probar que **todo funciona empaquetado** como va a correr de
  verdad (o si vas a conectarlo con `plantilla-react`, que también corre
  en Docker): `docker compose up -d --build`.

---

## 4. Tour guiado por las carpetas

```
src/
├── config/
│   ├── env.js       ← lee las variables de entorno (.env) UNA vez
│   └── db.js         ← conexión a la base de datos
├── controllers/       ← la lógica de qué hacer cuando llega cada petición
├── routes/             ← qué URL dispara qué controlador
├── middlewares/         ← funciones que se ejecutan ANTES del controlador
├── utils/                ← piezas reutilizables (errores, logger, etc.)
├── app.js                 ← arma todo junto
└── server.js                ← prende el motor (escucha el puerto)
```

### ¿Por qué está separado así?

Pensalo como una fábrica: `server.js` es el botón de encendido.
`app.js` es la línea de ensamblaje completa. `middlewares/` son las
estaciones de control de calidad por las que pasa CADA pieza antes de
llegar a su destino. `routes/` es el cartel que dice "esto va al puesto
tal". `controllers/` es el puesto de trabajo que realmente hace algo.
`utils/` son las herramientas que varios puestos comparten.

### El viaje de una petición, paso a paso

Cuando alguien hace `GET http://localhost:3010/health`, esto es lo que
pasa en orden (mirá `src/app.js` mientras leés esto):

1. **`helmet()`** — agrega cabeceras de seguridad a la respuesta antes de
   que exista siquiera una respuesta.
2. **`cors()`** — revisa si el sitio que está llamando tiene permiso
   (importante si `plantilla-react` u otro front llama a esta API).
3. **`compression()`** — prepara la respuesta para comprimirse (más
   rápido de transferir).
4. **`express.json()`** — si la petición trae un body en JSON, lo
   convierte en un objeto JavaScript usable (`req.body`).
5. **`cookieParser()`** — lee las cookies que mandó el navegador.
6. **`requestLogger`** — anota "llegó esta petición" en el log.
7. **`rateLimit()`** — cuenta cuántas peticiones mandó esa IP; si se pasó
   del límite, corta acá con un error, sin llegar más lejos.
8. **`routes`** — acá recién se decide: "esto es `/health`, va al
   controlador `getHealth`".
9. El **controlador** hace su trabajo (en este caso, responder
   `{ status: "ok" }`) y llama `res.json(...)`.
10. Si en cualquier paso anterior algo lanzó un error, **nunca** llega al
    controlador — salta directo al `errorHandler` (el último paso,
    siempre).

Esta lista en orden es exactamente lo que dicen los `app.use(...)` en
`src/app.js`, de arriba hacia abajo. El orden importa: por ejemplo,
`cookieParser()` tiene que ir ANTES que cualquier cosa que necesite leer
cookies.

---

## 5. Manejo de errores: la idea central de esta plantilla

**El problema que resuelve**: en un servidor sin este cuidado, si un
controlador lanza un error inesperado (por ejemplo, la base de datos no
responde), el proceso de Node puede morirse — y ahí se cae el servidor
entero, para TODOS los usuarios, no solo el que causó el error.

**La solución acá**: tres piezas que trabajan juntas.

```js
// src/utils/asyncHandler.js — envuelve cada controlador
exports.getAlgo = asyncHandler(async (req, res) => {
  // si esto lanza un error, asyncHandler lo atrapa y lo manda
  // al error handler en vez de dejar que rompa el servidor
});
```

```js
// src/utils/AppError.js — un error "esperado" con su código HTTP
throw new AppError("No encontrado", 404);
```

```js
// src/middlewares/errorHandler.js — el ÚLTIMO paso, siempre responde algo
// nunca deja que un error se escape sin respuesta
```

### Probalo vos mismo

```powershell
curl http://localhost:3010/error-demo
# {"error":{"message":"Error de demostración: esto es intencional"}}
```

Ese endpoint (`src/controllers/health.controller.js`, función
`throwDemo`) existe solo para que veas esto funcionando: lanza un error a
propósito, y aun así el servidor le responde bien al cliente **y sigue
vivo** para la siguiente petición. Probá `curl http://localhost:3010/health`
justo después — vas a ver que sigue respondiendo normal.

**Regla para cuando escribas tu propio código**: si algo puede fallar de
forma "esperada" (el usuario mandó datos inválidos, no encontró un
recurso, no tiene permiso), lanzá un `AppError` con el código HTTP
correcto. Si es un bug real tuyo, no hace falta que hagas nada especial —
`asyncHandler` + `errorHandler` lo atrapan igual, solo que el mensaje que
ve el cliente es más genérico (para no filtrar detalles internos).

---

## 6. Validación de datos con zod

**El problema que resuelve**: si un controlador confía en que
`req.query.value` va a existir y tener el tipo esperado, el día que no sea
así (falta el parámetro, o llega un tipo raro) el bug aparece adentro del
controlador, mezclado con la lógica de negocio, y es fácil que alguien se
olvide de chequearlo en algún endpoint nuevo.

**La solución acá**: [`zod`](https://zod.dev/) se usa en dos lugares
distintos.

### a) Variables de entorno (`src/config/env.js`)

Al arrancar el servidor, `env.js` valida TODAS las variables de `.env`
contra un schema. Si falta algo o el tipo no coincide, el proceso se
detiene ahí mismo con un mensaje claro — nunca arranca "a medias" para
fallar después de forma confusa.

```powershell
# probalo: arrancá con un PORT inválido
$env:PORT="no-es-un-numero"; node src/server.js
# Configuración de entorno inválida:
#   - PORT: Expected number, received nan
```

(Recordá borrar esa variable de entorno de tu sesión después, o abrí una
terminal nueva.)

### b) Datos que manda el cliente (`src/middlewares/validate.js`)

Para validar `body`/`query`/`params` de una request, se define un schema y
se monta como middleware **antes** del controlador:

```js
// src/routes/db.routes.js
const echoQuerySchema = z.object({
  value: z.string().trim().min(1, "es obligatorio").max(200),
});

router.get("/db-echo", validate(echoQuerySchema, "query"), getEcho);
```

El resultado validado queda en `req.validated.query` (no en `req.query` —
en Express 4, `req.query` no se puede reasignar). El controlador ya no
necesita chequear nada, solo usar el dato.

### Probalo vos mismo

```powershell
curl http://localhost:3010/db-echo
# {"error":{"message":"Datos de entrada inválidos","details":[{"field":"value","message":"Required"}]}}   ← 400

curl "http://localhost:3010/db-echo?value=hola"
# {"value":"hola"}   ← 200 (o 503 si databases/mssql no está levantado)
```

---

## 7. CSRF: qué es y cómo funciona acá

### El problema que resuelve (explicado sin jerga)

Imaginate que estás logueado en tu banco en una pestaña. En otra pestaña,
entrás a una página maliciosa que, sin que te des cuenta, manda un
formulario a `tubanco.com/transferir` — el navegador manda tus cookies de
sesión automáticamente (así funcionan las cookies), y si el banco no se
protege, ¡la transferencia se hace! Eso es un ataque CSRF (Cross-Site
Request Forgery).

### Cómo se protege esta plantilla

El servidor pide que, además de la cookie (que el navegador manda solo),
el cliente mande un "token secreto" en un header. La página maliciosa no
tiene forma de conseguir ese token (JavaScript de otro sitio no puede
leerlo), así que su petición falsa se rechaza.

### Probalo vos mismo

```powershell
# 1) pedir el token (esto también deja una cookie)
curl -c cookies.txt http://localhost:3010/csrf-token
# {"csrfToken":"abc123..."}

# 2) mandar el token en el header, junto con la cookie
curl -b cookies.txt -H "X-CSRF-Token: abc123..." -X POST http://localhost:3010/csrf-demo
# {"message":"Token CSRF válido, petición aceptada"}

# 3) sin el token: rechazado
curl -b cookies.txt -X POST http://localhost:3010/csrf-demo
# {"error":{"message":"Token CSRF inválido o ausente"}}  ← 403
```

Fijate que esto solo hace falta en rutas que **cambian algo** (POST, PUT,
PATCH, DELETE). Las rutas GET (como `/health`) no lo necesitan, porque
"leer" datos no debería tener efectos secundarios.

---

## 8. Base de datos: SQL Server

`src/config/db.js` mantiene una única conexión "pool" (un grupo de
conexiones reutilizables) a la base de datos, en vez de abrir una
conexión nueva cada vez que llega una petición — abrir una conexión es
lento, y hacerlo por cada request agotaría los recursos del servidor de
base de datos bajo uso real.

### Probalo vos mismo (necesita `databases/mssql` levantado)

```powershell
cd ..\..\databases\mssql
docker compose up -d
# esperá ~20-30s la primera vez (SQL Server tarda en arrancar)

cd ..\..\projects\plantilla-node
curl http://localhost:3010/db-health
# {"db":"ok","serverTime":"...","version":"Microsoft SQL Server 2022..."}
```

### El patrón de seguridad más importante acá: queries parametrizadas

```js
// BIEN — el valor viaja separado del SQL, imposible de "inyectar"
pool.request().input("id", sql.Int, req.params.id).query("SELECT * FROM Tabla WHERE Id = @id");

// MAL — nunca hagas esto con un valor que viene del cliente
pool.request().query(`SELECT * FROM Tabla WHERE Id = ${req.params.id}`);
```

La versión "MAL" es una inyección SQL esperando a pasar: alguien podría
mandar `id = "1; DROP TABLE Tabla;"` y ejecutar lo que quiera. Mirá
`src/controllers/db.controller.js` (función `getEcho`) para el patrón
completo.

---

## 9. Manos a la obra: creá tu primer endpoint propio

Vamos a agregar un endpoint `GET /saludo?nombre=Martin` que responda
`{ "mensaje": "Hola, Martin" }`.

**Paso 1** — creá el controlador, `src/controllers/saludo.controller.js`:

```js
const asyncHandler = require("../utils/asyncHandler");

// req.validated.query.nombre ya pasó por saludoQuerySchema (ver la ruta):
// existe y no está vacío, así que no hace falta chequearlo de nuevo acá.
exports.getSaludo = asyncHandler(async (req, res) => {
  res.json({ mensaje: `Hola, ${req.validated.query.nombre}` });
});
```

**Paso 2** — creá la ruta, `src/routes/saludo.routes.js`, con el schema de
validación:

```js
const { Router } = require("express");
const { z } = require("zod");
const validate = require("../middlewares/validate");
const { getSaludo } = require("../controllers/saludo.controller");

const router = Router();

const saludoQuerySchema = z.object({
  nombre: z.string().trim().min(1, "es obligatorio"),
});

router.get("/saludo", validate(saludoQuerySchema, "query"), getSaludo);

module.exports = router;
```

**Paso 3** — montala en `src/routes/index.js` (agregá estas dos líneas
junto a las que ya existen):

```js
const saludoRoutes = require("./saludo.routes");
// ...
router.use("/", saludoRoutes);
```

**Paso 4** — probalo (si usás `npm run dev`, ya se recargó solo):

```powershell
curl "http://localhost:3010/saludo?nombre=Martin"
# {"mensaje":"Hola, Martin"}

curl http://localhost:3010/saludo
# {"error":{"message":"Datos de entrada inválidos","details":[{"field":"nombre","message":"Required"}]}}   ← 400
```

Ese es el patrón completo: schema de `zod` que valida el input, controlador
envuelto en `asyncHandler` que confía en `req.validated`, ruta que conecta
ambos, y montaje en el índice. Todo lo que agregues de acá en adelante
sigue esta misma receta.

---

## 10. Tests: que el código se pruebe solo

**El problema que resuelve**: hasta ahora, cada vez que probamos algo
(CSRF, validación, el endpoint `/saludo`) lo hicimos a mano con `curl`. Eso
funciona hoy, pero ¿quién se acuerda de repetir las mismas seis pruebas a
mano dentro de tres meses, cuando toques `errorHandler.js` para agregar
algo? Un test hace exactamente eso, solo, en segundos.

### Cómo está armado acá

[Vitest](https://vitest.dev/) es el que ejecuta los tests, y
[Supertest](https://github.com/ladjs/supertest) simula peticiones HTTP
contra `app.js` **sin levantar un puerto real** — por eso `app.js`
(`module.exports = app`) está separado de `server.js` (el que sí escucha
un puerto): los tests importan el primero y nunca tocan el segundo.

```powershell
npm test          # corre todos los tests una vez
npm run test:watch  # los re-corre solo cuando guardás un archivo
```

Ya hay tests de ejemplo en `test/` que cubren lo que fuimos viendo:
`health.test.js` (el patrón `asyncHandler`/`AppError`/`errorHandler`),
`csrf.test.js` (el flujo completo del token), `validate.test.js` (el
middleware de zod) y `env.test.js` (el fail-fast de producción). Son la
referencia a copiar para lo que agregues vos.

> `/db-health` y `/db-echo` a propósito **no** tienen test automático:
> dependen de que `databases/mssql` esté levantado, y un test que depende
> de infraestructura externa es lento y frágil. Esos se siguen probando a
> mano (sección 8) — `validate.test.js` ya cubre la parte de validación de
> `/db-echo` de forma aislada, sin necesitar la base de datos.

### Probalo vos mismo: testeá el endpoint que creaste en la sección 9

Creá `test/saludo.test.js`:

```js
import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("GET /saludo", () => {
  it("con nombre responde el saludo", async () => {
    const res = await request(app).get("/saludo").query({ nombre: "Martin" });

    expect(res.status).toBe(200);
    expect(res.body.mensaje).toBe("Hola, Martin");
  });

  it("sin nombre responde 400", async () => {
    const res = await request(app).get("/saludo");

    expect(res.status).toBe(400);
  });
});
```

```powershell
npm test
# ✓ test/saludo.test.js (2 tests)
```

Ese es el patrón: `describe` agrupa, `it` es un caso concreto, `expect`
afirma lo que tiene que pasar. Nada de esto reemplaza probar a mano
mientras programás — pero una vez que algo ya anda, un test se asegura de
que **siga andando** sin que vos tengas que acordarte de volver a probarlo.

---

## 11. Glosario

- **Middleware**: una función que se ejecuta ANTES de llegar al
  controlador final (puede revisar, modificar o directamente cortar la
  petición).
- **Endpoint**: una combinación de método HTTP + URL que el servidor sabe
  responder (ej. `GET /health`).
- **Pool de conexiones**: un grupo de conexiones a la base de datos ya
  abiertas y listas para reusar, en vez de abrir/cerrar una por cada
  consulta.
- **CSRF**: un ataque donde un sitio malicioso hace que el navegador de la
  víctima mande una petición no deseada a otro sitio donde está logueada.
- **CORS**: la regla del navegador que decide si el JavaScript de un sitio
  puede llamar a una API en otro dominio/puerto.
- **Cookie httpOnly**: una cookie que JavaScript no puede leer (solo viaja
  automáticamente con las peticiones) — protege contra robo vía XSS.
- **Query parametrizada**: una consulta SQL donde los valores variables se
  mandan separados del texto de la consulta, evitando inyección SQL.
- **Schema (zod)**: una descripción declarativa de la forma esperada de un
  dato (tipos, obligatorio/opcional, límites) que se puede usar para
  validar un valor real contra ella.
- **Test**: código que verifica automáticamente que otro código hace lo
  que se espera, comparando un resultado real contra uno esperado
  (`expect(...)`).
- **Mock**: un reemplazo falso de algo (una función, una dependencia)
  durante un test, para no depender de lo real — ej. simular
  `process.exit` en `env.test.js` para que no mate de verdad el proceso.

## 12. Para seguir

- `README.md` — referencia técnica más compacta de todo lo mismo.
- `.claude/skills/plantilla-node/SKILL.md` — si vas a pedirle a una IA que
  trabaje en este proyecto, ese archivo la orienta.
- Documentación oficial de [Express](https://expressjs.com/es/) y de
  [`mssql`](https://www.npmjs.com/package/mssql).
