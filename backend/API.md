# Contrato de la API — SNAKE PODA

Lo que el backend ofrece hoy y cómo se usa desde el frontend. Sigue la guía UT5/UT6 (escenarios, configuraciones, simulaciones y **solicitudes de demostración**).

> **Pendiente de decisión del equipo:** `docs/API.md` (frontend) describe otro contrato, con **reservas**, roles `cliente`/`admin` e ids de texto. Hasta que se unifiquen, el frontend conectado a este backend no podrá usar la sección de reservas.

## Reglas generales

- URL base en local: `http://localhost:3000`. En el frontend: `VITE_API_URL=http://localhost:3000` en `.env.local`.
- Todas las rutas empiezan con `/api`. Peticiones y respuestas en JSON, con nombres en camelCase.
- Los `id` son **números**.
- Sesión: el login y el registro devuelven un `token` (JWT, dura 8 horas). En las rutas 🔒 se envía `Authorization: Bearer <token>`.
- CORS permitido para `http://localhost:5173` y `http://localhost:5174` (configurable con `CORS_ORIGIN`).

### Errores

Todos responden con su código HTTP y este cuerpo:

```json
{ "mensaje": "Texto para mostrar al usuario, en español" }
```

| Código | Cuándo |
|---|---|
| 400 | Datos inválidos o incompletos (el mensaje dice qué campo) |
| 401 | Sin sesión, token inválido o vencido, o correo/contraseña incorrectos |
| 403 | Con sesión pero sin permiso para esa acción |
| 404 | La ruta o el recurso no existe |
| 409 | El correo ya está registrado |

## Tipos

```ts
type Rol = 'administrador' | 'operador' | 'visitante'

interface Usuario { id: number; nombre: string; email: string; rol: Rol }
interface Sesion  { token: string; usuario: Usuario }

interface Escenario {
  id: number; nombre: string; especie: string
  alturaM: number; diametroTroncoCm: number; numRamas: number
  dificultad: 'baja' | 'media' | 'alta'
}

interface Configuracion {
  id: number; nombre: string            // "Básica" | "Estándar" | "Extendida"
  numModulos: number; longitudM: number; diametroAgarrePulg: number; fuerzaCorteN: number
}

interface Simulacion {
  id: number
  usuarioId: number | null; usuarioNombre: string | null
  escenarioId: number; escenarioNombre: string
  configuracionId: number; configuracionNombre: string
  ramasCortadas: number; duracionS: number; exitosa: boolean
  creadoEn: string                      // "2026-11-20T15:30:00.123" (hora del servidor)
}

type TipoOrganizacion = 'municipio' | 'agricultor' | 'empresa' | 'independiente'
type EstadoSolicitud  = 'pendiente' | 'confirmada' | 'realizada' | 'cancelada'

interface Solicitud {
  id: number; organizacionId: number
  organizacion: string; tipo: TipoOrganizacion
  ciudad: string | null; telefono: string | null; email: string | null
  fechaPreferida: string | null         // "AAAA-MM-DD"
  mensaje: string | null
  estado: EstadoSolicitud
  creadoEn: string
}
```

## Rutas

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `GET /api/salud` | público | Estado de la API y de la base de datos |
| `POST /api/auth/registro` | público | Crea una cuenta `visitante` y devuelve `Sesion` |
| `POST /api/auth/login` | público | Devuelve `Sesion` |
| `GET /api/auth/me` | 🔒 | Devuelve el `Usuario` del token |
| `GET /api/escenarios` | público | `Escenario[]` |
| `GET /api/configuraciones` | público | `Configuracion[]` |
| `POST /api/simulaciones` | público (token opcional) | Registra una simulación |
| `GET /api/simulaciones?escenario=ID` | 🔒 | Historial (visitante: solo las suyas; administrador/operador: todas) |
| `POST /api/solicitudes` | público (token opcional) | Registra una organización y su solicitud de demostración |
| `GET /api/solicitudes?estado=pendiente` | 🔒 administrador, operador | `Solicitud[]` |
| `PATCH /api/solicitudes/:id/estado` | 🔒 administrador | Cambia el estado |

### `GET /api/salud`

**200** `{ "estado": "ok", "baseDeDatos": "conectada", "hora": "..." }` · **503** si no hay conexión con la base de datos.

### `POST /api/auth/registro`

```json
{ "nombre": "Ana Pérez", "email": "ana@correo.com", "password": "secreto123" }
```

La contraseña debe tener al menos 6 caracteres; el máximo es 72 bytes, el límite de bcrypt (unos 72 caracteres sin tildes). Si se envía `telefono`, se ignora porque la tabla `usuarios` no lo guarda. **201** con `Sesion`, que ya deja la sesión iniciada. **400** si faltan datos o son inválidos, **409** si el correo ya existe.

### `POST /api/auth/login`

```json
{ "email": "ana@correo.com", "password": "secreto123" }
```

**200** con `Sesion` · **401** con `"Correo o contraseña incorrectos."`

### `GET /api/auth/me` 🔒

**200** con `Usuario` · **401** si el token falta, es inválido o venció.

### `POST /api/simulaciones`

Se envía cada vez que el robot termina una poda (cuando la demo llega a la fase `terminado`). Si hay sesión, la simulación queda a nombre del usuario.

```json
{ "escenarioId": 1, "configuracionId": 2, "ramasCortadas": 1, "duracionS": 42, "exitosa": true }
```

`exitosa` es opcional (por defecto `true`). **201** con la `Simulacion` creada · **400** si un dato es inválido o si el escenario o la configuración no existen · **401** si se envía un token vencido o de un usuario que ya no existe.

### `GET /api/simulaciones` 🔒

Filtro opcional `?escenario=ID`. Devuelve `Simulacion[]`, de la más reciente a la más antigua (máximo 200).

### `POST /api/solicitudes`

Formulario "Solicitar demostración".

```json
{
  "organizacion": "GAMLP Áreas Verdes",
  "tipo": "municipio",
  "ciudad": "La Paz",
  "telefono": "71234567",
  "email": "verdes@lapaz.bo",
  "fechaPreferida": "2026-12-15",
  "mensaje": "Queremos ver una demostración en la plaza Murillo."
}
```

Obligatorios: `organizacion`, `tipo` y **al menos uno** entre `telefono` y `email`. `fechaPreferida` no puede estar en el pasado. **201** con la `Solicitud` en estado `pendiente`.

### `GET /api/solicitudes` 🔒 administrador u operador

Filtro opcional `?estado=pendiente`. Devuelve `Solicitud[]`. **403** para visitantes.

### `PATCH /api/solicitudes/:id/estado` 🔒 administrador

```json
{ "estado": "confirmada" }
```

**200** con la `Solicitud` actualizada · **404** si no existe.

## Auditoría

Cada registro, login, simulación, solicitud y cambio de estado deja una fila en la tabla `auditoria`, con el usuario (si lo hay), la acción, la tabla afectada, el id del registro y la IP de origen.

## Cuentas de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| administrador | admin@snakepoda.com | admin123 |
| operador | operador@snakepoda.com | operador123 |
| visitante | cliente@demo.com | cliente123 |
