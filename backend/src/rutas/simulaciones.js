import { Router } from 'express'
import { registrarAuditoria } from '../auditoria.js'
import { requiereSesion, sesionOpcional } from '../auth.js'
import { ERROR_PG, pool, transaccion } from '../db.js'
import { ApiError } from '../errores.js'
import { booleano, entero } from '../validar.js'

const router = Router()

/** Roles que ven el historial de todos; el resto solo ve sus propias simulaciones. */
const ROLES_HISTORIAL_COMPLETO = ['administrador', 'operador']

const SELECT_SIMULACION = `
  SELECT s.id,
         s.usuario_id       AS "usuarioId",
         u.nombre           AS "usuarioNombre",
         s.escenario_id     AS "escenarioId",
         e.nombre           AS "escenarioNombre",
         s.configuracion_id AS "configuracionId",
         c.nombre           AS "configuracionNombre",
         s.ramas_cortadas   AS "ramasCortadas",
         s.duracion_s       AS "duracionS",
         s.exitosa,
         s.creado_en        AS "creadoEn"
  FROM simulaciones s
  JOIN escenarios e ON e.id = s.escenario_id
  JOIN configuraciones_robot c ON c.id = s.configuracion_id
  LEFT JOIN usuarios u ON u.id = s.usuario_id`

// POST /api/simulaciones — registra el resultado de una simulación. Con sesión, queda a nombre del usuario.
router.post('/', sesionOpcional, async (req, res) => {
  const datos = req.body ?? {}
  const escenarioId = entero(datos.escenarioId, 'escenarioId', { min: 1 })
  const configuracionId = entero(datos.configuracionId, 'configuracionId', { min: 1 })
  const ramasCortadas = entero(datos.ramasCortadas, 'ramasCortadas', { max: 1000 })
  const duracionS = entero(datos.duracionS, 'duracionS', { max: 86_400 })
  const exitosa = booleano(datos.exitosa, 'exitosa', { porDefecto: true })

  try {
    const simulacion = await transaccion(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO simulaciones (usuario_id, escenario_id, configuracion_id, ramas_cortadas, duracion_s, exitosa)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [req.usuario?.id ?? null, escenarioId, configuracionId, ramasCortadas, duracionS, exitosa],
      )
      const id = rows[0].id
      await registrarAuditoria(db, req, { accion: 'CREAR', tabla: 'simulaciones', registroId: id })
      return (await db.query(`${SELECT_SIMULACION} WHERE s.id = $1`, [id])).rows[0]
    })
    res.status(201).json(simulacion)
  } catch (error) {
    if (error.code === ERROR_PG.LLAVE_FORANEA) {
      // El token es válido pero su usuario ya no existe en la base.
      if (error.constraint?.includes('usuario')) throw new ApiError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')
      throw new ApiError(400, 'El escenario o la configuración indicada no existe.')
    }
    throw error
  }
})

// GET /api/simulaciones?escenario=ID — historial, de la más reciente a la más antigua.
router.get('/', requiereSesion, async (req, res) => {
  const escenarioId = entero(req.query.escenario, 'escenario', { requerido: false, min: 1 })

  const condiciones = []
  const parametros = []
  if (escenarioId !== null) {
    parametros.push(escenarioId)
    condiciones.push(`s.escenario_id = $${parametros.length}`)
  }
  if (!ROLES_HISTORIAL_COMPLETO.includes(req.usuario.rol)) {
    parametros.push(req.usuario.id)
    condiciones.push(`s.usuario_id = $${parametros.length}`)
  }
  const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : ''

  const { rows } = await pool.query(`${SELECT_SIMULACION} ${donde} ORDER BY s.creado_en DESC, s.id DESC LIMIT 200`, parametros)
  res.json(rows)
})

export default router
