import { Router } from 'express'
import { registrarAuditoria } from '../auditoria.js'
import { requiereRol, requiereSesion, sesionOpcional } from '../auth.js'
import { pool, transaccion } from '../db.js'
import { ApiError } from '../errores.js'
import { correo, entero, fecha, opcion, texto } from '../validar.js'

const router = Router()

export const TIPOS_ORGANIZACION = ['municipio', 'agricultor', 'empresa', 'independiente']
export const ESTADOS_SOLICITUD = ['pendiente', 'confirmada', 'realizada', 'cancelada']

const SELECT_SOLICITUD = `
  SELECT sd.id,
         sd.organizacion_id AS "organizacionId",
         o.nombre           AS "organizacion",
         o.tipo,
         o.ciudad,
         o.telefono,
         o.email,
         sd.fecha_preferida AS "fechaPreferida",
         sd.mensaje,
         sd.estado,
         sd.creado_en       AS "creadoEn"
  FROM solicitudes_demo sd
  JOIN organizaciones o ON o.id = sd.organizacion_id`

function hoy() {
  const ahora = new Date()
  const dos = (n) => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`
}

// POST /api/solicitudes — una organización pide una demostración. Público (con o sin sesión).
router.post('/', sesionOpcional, async (req, res) => {
  const datos = req.body ?? {}
  const organizacion = texto(datos.organizacion, 'organizacion', { min: 2, max: 150 })
  const tipo = opcion(datos.tipo, 'tipo', TIPOS_ORGANIZACION)
  const ciudad = texto(datos.ciudad, 'ciudad', { requerido: false, max: 80 })
  const telefono = texto(datos.telefono, 'telefono', { requerido: false, min: 6, max: 20 })
  const email = correo(datos.email, 'email', { requerido: false })
  const fechaPreferida = fecha(datos.fechaPreferida, 'fechaPreferida', { requerido: false })
  const mensaje = texto(datos.mensaje, 'mensaje', { requerido: false, max: 2000 })

  if (!telefono && !email) throw new ApiError(400, 'Indica un teléfono o un correo para poder contactarte.')
  if (fechaPreferida && fechaPreferida < hoy()) throw new ApiError(400, 'La fecha preferida no puede estar en el pasado.')

  const solicitud = await transaccion(async (db) => {
    const org = await db.query(
      `INSERT INTO organizaciones (nombre, tipo, ciudad, telefono, email)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [organizacion, tipo, ciudad, telefono, email],
    )
    const sol = await db.query(
      `INSERT INTO solicitudes_demo (organizacion_id, fecha_preferida, mensaje)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [org.rows[0].id, fechaPreferida, mensaje],
    )
    const id = sol.rows[0].id
    await registrarAuditoria(db, req, { accion: 'CREAR', tabla: 'solicitudes_demo', registroId: id })
    return (await db.query(`${SELECT_SOLICITUD} WHERE sd.id = $1`, [id])).rows[0]
  })
  res.status(201).json(solicitud)
})

// GET /api/solicitudes?estado=pendiente — lista para el equipo (administrador u operador).
router.get('/', requiereSesion, requiereRol('administrador', 'operador'), async (req, res) => {
  const estado = opcion(req.query.estado, 'estado', ESTADOS_SOLICITUD, { requerido: false })
  const { rows } = estado
    ? await pool.query(`${SELECT_SOLICITUD} WHERE sd.estado = $1 ORDER BY sd.creado_en DESC, sd.id DESC`, [estado])
    : await pool.query(`${SELECT_SOLICITUD} ORDER BY sd.creado_en DESC, sd.id DESC`)
  res.json(rows)
})

// PATCH /api/solicitudes/:id/estado — cambia el estado (solo administrador).
router.patch('/:id/estado', requiereSesion, requiereRol('administrador'), async (req, res) => {
  const id = entero(req.params.id, 'id', { min: 1 })
  const estado = opcion(req.body?.estado, 'estado', ESTADOS_SOLICITUD)

  const solicitud = await transaccion(async (db) => {
    const { rowCount } = await db.query('UPDATE solicitudes_demo SET estado = $1 WHERE id = $2', [estado, id])
    if (rowCount === 0) throw new ApiError(404, 'La solicitud no existe.')
    await registrarAuditoria(db, req, { accion: 'ACTUALIZAR', tabla: 'solicitudes_demo', registroId: id })
    return (await db.query(`${SELECT_SOLICITUD} WHERE sd.id = $1`, [id])).rows[0]
  })
  res.json(solicitud)
})

export default router
