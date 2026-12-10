# SNAKE PODA — Backend

API REST de la plataforma SNAKE PODA: Node.js + Express + PostgreSQL. Los endpoints, datos y errores están en [API.md](API.md).

## Requisitos

- Node.js 22 o superior
- PostgreSQL (el instalado en la máquina) **o** Docker

## Puesta en marcha con el PostgreSQL instalado

SNAKE PODA usa **su propia base y su propio usuario** (`snakepoda`), separados de cualquier otro proyecto que esté en el mismo servidor.

1. **Crear la base y el usuario (una sola vez).** Pide la contraseña de `postgres`:

   ```bash
   psql -U postgres -f sql/00_crear_bd.sql
   ```

   En Windows, si `psql` no está en el PATH: `"C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -f sql/00_crear_bd.sql`

2. **Configurar.** Copia `.env.example` como `.env`. Los valores por defecto ya apuntan a la base `snakepoda`; solo cambia `JWT_SECRET`.

3. **Instalar y crear las tablas:**

   ```bash
   npm install
   npm run db:init        # tablas + datos iniciales
   npm run db:verificar   # pruebas de QA de la guía (JOIN y llave foránea)
   ```

4. **Arrancar:**

   ```bash
   npm run dev            # se reinicia solo al guardar cambios
   ```

   Comprueba que responda en http://localhost:3000/api/salud

`db:init` solo trabaja sobre una base llamada `snakepoda`, nunca borra nada y, si las tablas ya existen, no hace nada.

## Pruebas automáticas

```bash
npm test
```

Prueba los 11 endpoints (31 casos: datos válidos e inválidos, permisos por rol, tokens vencidos, CORS y auditoría). **No usa tu base de datos:** crea un PostgreSQL temporal en la carpeta `.pgprueba` (puerto 5499), lo llena con `db:init`, corre las pruebas y lo borra al terminar.

Necesita los programas de PostgreSQL (`initdb`, `pg_ctl`, `psql`). En Windows se encuentran solos si PostgreSQL está instalado en la ruta estándar; si no, indica la carpeta con la variable `PG_BIN`. Si el puerto 5499 está ocupado, usa otro con `PRUEBA_PUERTO`.

## Puesta en marcha con Docker (alternativa)

```bash
docker compose up --build
```

Levanta PostgreSQL (en el puerto **5433**, para no chocar con uno ya instalado) y la API en el 3000. Las tablas y los datos iniciales se crean solos la primera vez.

## Despliegue en Vercel (producción)

- `api/index.js` exporta la app de Express como función serverless y `vercel.json` redirige todo a ella. `server.js` solo se usa en local y Docker.
- En Vercel, el *Root Directory* del proyecto es `backend`.
- Variables de entorno (Settings → Environment Variables; nunca en el repositorio): `DATABASE_URL` (Neon, con `?sslmode=require` y host *pooler*), `JWT_SECRET` (32+ caracteres aleatorios) y `CORS_ORIGIN` (dominio del frontend, con `https://`).
- Dominio de la API: `apisnake.modaldevj.com` (Settings → Domains). Comprobar con https://apisnake.modaldevj.com/api/salud
- La base de Neon se crea ejecutando `sql/01_esquema.sql` (y `02_datos.sql` para los datos iniciales) en el SQL Editor.

## Conectar el frontend

En la raíz del proyecto (frontend), crea `.env.local` con:

```
VITE_API_URL=http://localhost:3000
```

Y reinicia `npm run dev` del frontend.

La API acepta peticiones de `http://localhost:5173` y `http://localhost:5174` (Vite usa el 5174 cuando el 5173 está ocupado). Si el frontend abre en otro puerto, agrégalo a `CORS_ORIGIN` en `.env` y reinicia la API. Si no lo haces, el frontend dirá "No se pudo conectar con el servidor".

## Estructura

```
backend/
├── server.js            Arranca el servidor
├── src/
│   ├── app.js           Express: CORS, JSON, rutas y errores
│   ├── config.js        Variables de entorno
│   ├── db.js            Conexión a PostgreSQL y transacciones
│   ├── auth.js          JWT: crear token, exigir sesión y rol
│   ├── auditoria.js     Registro en la tabla auditoria
│   ├── validar.js       Validación de los datos recibidos
│   ├── errores.js       Formato de errores { mensaje }
│   └── rutas/           salud, auth, catalogo (escenarios y configuraciones), simulaciones, solicitudes
├── sql/
│   ├── 00_crear_bd.sql  Usuario y base propios (se ejecuta una vez como postgres)
│   ├── 01_esquema.sql   DDL de la guía (exportado de dbdiagram.io)
│   ├── 02_datos.sql     Datos iniciales y cuentas de prueba
│   └── 03_verificacion.sql  Consultas de QA de la guía
├── scripts/
│   ├── db.js            db:init y db:verificar
│   └── probar.js        npm test (base temporal + pruebas)
├── test/api.test.js     Pruebas de todos los endpoints
├── docker-compose.yml   API + PostgreSQL en contenedores
└── Dockerfile
```
