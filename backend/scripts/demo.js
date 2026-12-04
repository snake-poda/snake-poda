// npm run demo — Recorrido por la API para presentarla en clase.
// Requiere la API encendida (npm run dev en otra terminal). Presiona Enter para avanzar cada paso.
// Con --sin-pausa corre todo seguido.

import { createInterface } from 'node:readline/promises'
import pg from 'pg'

const BASE = `http://localhost:${process.env.PORT || 3000}/api`
const PAUSA = !process.argv.includes('--sin-pausa')
const consola = createInterface({ input: process.stdin, output: process.stdout })

const c = {
  titulo: (t) => `\x1b[1;36m${t}\x1b[0m`,
  peticion: (t) => `\x1b[33m${t}\x1b[0m`,
  ok: (t) => `\x1b[32m${t}\x1b[0m`,
  error: (t) => `\x1b[31m${t}\x1b[0m`,
  suave: (t) => `\x1b[90m${t}\x1b[0m`,
}

let numero = 0
async function paso(titulo, explicacion) {
  numero++
  if (PAUSA && numero > 1) await consola.question(c.suave('\n   [Enter] siguiente paso…'))
  console.log(`\n${c.titulo(`━━ ${numero}. ${titulo}`)}`)
  if (explicacion) console.log(c.suave(`   ${explicacion}`))
}

function recortar(datos) {
  // Muestra listas largas y tokens de forma legible.
  const texto = JSON.stringify(datos, (clave, valor) => (clave === 'token' ? `${valor.slice(0, 30)}…` : valor), 2)
  const lineas = texto.split('\n')
  return lineas.length > 28 ? [...lineas.slice(0, 28), '  …'].join('\n') : texto
}

async function pedir(metodo, ruta, { cuerpo, token, etiquetaToken } = {}) {
  console.log(c.peticion(`\n   ${metodo} /api${ruta}${etiquetaToken ? `   (con token de ${etiquetaToken})` : ''}`))
  if (cuerpo) console.log(c.suave(JSON.stringify(cuerpo, null, 2).replace(/^/gm, '   ')))
  const respuesta = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { ...(cuerpo && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  const datos = await respuesta.json()
  const color = respuesta.ok ? c.ok : c.error
  console.log(color(`\n   ← HTTP ${respuesta.status}`))
  console.log(recortar(datos).replace(/^/gm, '   '))
  return datos
}

function fechaDesdeHoy(dias) {
  const f = new Date()
  f.setDate(f.getDate() + dias)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

try {
  await fetch(`${BASE}/salud`)
} catch {
  console.error(c.error('✗ La API no responde. Enciéndela primero en otra terminal con: npm run dev'))
  process.exit(1)
}

console.log(c.titulo('\nSNAKE PODA — Demostración del backend (API REST + PostgreSQL)'))
console.log(c.suave(`API: ${BASE}`))

await paso('Estado del servicio', 'La API responde y está conectada a PostgreSQL.')
await pedir('GET', '/salud')

await paso('Escenarios para la simulación', 'Datos que vienen de la tabla escenarios.')
await pedir('GET', '/escenarios')

await paso('Configuraciones modulares del robot', 'Tabla configuraciones_robot: Básica, Estándar y Extendida.')
await pedir('GET', '/configuraciones')

await paso('Login con contraseña incorrecta', 'La API rechaza el acceso con 401.')
await pedir('POST', '/auth/login', { cuerpo: { email: 'admin@snakepoda.com', password: 'equivocada' } })

await paso('Login del administrador', 'Devuelve un token JWT; la contraseña nunca sale en la respuesta.')
const admin = await pedir('POST', '/auth/login', { cuerpo: { email: 'admin@snakepoda.com', password: 'admin123' } })

await paso('Login de un visitante (cliente)')
const visitante = await pedir('POST', '/auth/login', { cuerpo: { email: 'cliente@demo.com', password: 'cliente123' } })

await paso('El visitante registra una simulación', 'Al terminar la simulación 3D, el frontend envía el resultado.')
await pedir('POST', '/simulaciones', {
  token: visitante.token,
  etiquetaToken: 'visitante',
  cuerpo: { escenarioId: 1, configuracionId: 3, ramasCortadas: 1, duracionS: 48, exitosa: true },
})

await paso('Simulación con un escenario que no existe', 'La llave foránea de PostgreSQL lo impide: 400.')
await pedir('POST', '/simulaciones', { cuerpo: { escenarioId: 99, configuracionId: 1, ramasCortadas: 1, duracionS: 10 } })

await paso('Historial de simulaciones (administrador)', 'JOIN de simulaciones con escenarios, configuraciones y usuarios.')
await pedir('GET', '/simulaciones', { token: admin.token, etiquetaToken: 'administrador' })

await paso('Un municipio solicita una demostración', 'Formulario público: crea la organización y la solicitud en una sola transacción.')
const solicitud = await pedir('POST', '/solicitudes', {
  cuerpo: {
    organizacion: 'GAMLP — Unidad de Áreas Verdes',
    tipo: 'municipio',
    ciudad: 'La Paz',
    telefono: '71234567',
    email: 'areasverdes@lapaz.bo',
    fechaPreferida: fechaDesdeHoy(14),
    mensaje: 'Queremos ver el robot en los eucaliptos de la avenida.',
  },
})

await paso('Un visitante intenta ver todas las solicitudes', 'No tiene permiso: 403.')
await pedir('GET', '/solicitudes', { token: visitante.token, etiquetaToken: 'visitante' })

await paso('El administrador confirma la solicitud')
await pedir('PATCH', `/solicitudes/${solicitud.id}/estado`, {
  token: admin.token,
  etiquetaToken: 'administrador',
  cuerpo: { estado: 'confirmada' },
})

// Vista directa de la base de datos (seguridad y auditoría).
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()

await paso('Contraseñas en la base de datos', 'Se guardan cifradas con bcrypt, nunca en texto plano.')
const usuarios = await db.query(
  `SELECT u.email, r.nombre AS rol, left(u.password_hash, 29) || '…' AS password_hash
   FROM usuarios u JOIN roles r ON r.id = u.rol_id ORDER BY u.id LIMIT 5`,
)
console.table(usuarios.rows)

await paso('Tabla auditoria (UT6)', 'Todo lo que hicimos quedó registrado con usuario, acción e IP.')
const auditoria = await db.query(
  `SELECT a.id::int AS id, coalesce(u.email, '(sin sesión)') AS usuario, a.accion, a.tabla_afectada AS tabla,
          a.registro_id AS registro, a.ip_origen AS ip,
          to_char((a.creado_en AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'America/La_Paz', 'HH24:MI:SS') AS hora
   FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id
   ORDER BY a.id DESC LIMIT 8`,
)
console.table(auditoria.rows.reverse())

await db.end()
console.log(c.ok('\n✓ Fin de la demostración.\n'))
consola.close()
