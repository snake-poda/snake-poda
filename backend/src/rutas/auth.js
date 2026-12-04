import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { registrarAuditoria } from '../auditoria.js'
import { crearToken, requiereSesion } from '../auth.js'
import { ERROR_PG, pool, transaccion } from '../db.js'
import { ApiError } from '../errores.js'
import { correo, texto } from '../validar.js'

const router = Router()

const LARGO_MINIMO_PASSWORD = 6
const ROL_REGISTRO = 'visitante'

const SELECT_USUARIO = `
  SELECT u.id, u.nombre, u.email, r.nombre AS rol
  FROM usuarios u
  JOIN roles r ON r.id = u.rol_id`

function contrasena(valor) {
  if (typeof valor !== 'string' || valor.length === 0) throw new ApiError(400, 'Falta el campo "password".')
  if (valor.length < LARGO_MINIMO_PASSWORD) {
    throw new ApiError(400, `La contraseña debe tener al menos ${LARGO_MINIMO_PASSWORD} caracteres.`)
  }
  // bcrypt solo usa los primeros 72 bytes; las tildes y emojis ocupan más de un byte.
  if (Buffer.byteLength(valor, 'utf8') > 72) throw new ApiError(400, 'La contraseña es demasiado larga.')
  return valor
}

// POST /api/auth/registro — crea una cuenta (siempre con rol visitante) y ya inicia la sesión.
router.post('/registro', async (req, res) => {
  const datos = req.body ?? {}
  const nombre = texto(datos.nombre, 'nombre', { min: 2, max: 100 })
  const email = correo(datos.email)
  const passwordHash = await bcrypt.hash(contrasena(datos.password), 10)

  try {
    const usuario = await transaccion(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO usuarios (rol_id, nombre, email, password_hash)
         SELECT id, $1, $2, $3 FROM roles WHERE nombre = $4
         RETURNING id`,
        [nombre, email, passwordHash, ROL_REGISTRO],
      )
      if (rows.length === 0) throw new Error(`No existe el rol "${ROL_REGISTRO}" en la tabla roles.`)
      const id = rows[0].id
      await registrarAuditoria(db, req, { accion: 'REGISTRO', tabla: 'usuarios', registroId: id, usuarioId: id })
      return (await db.query(`${SELECT_USUARIO} WHERE u.id = $1`, [id])).rows[0]
    })
    res.status(201).json({ token: crearToken(usuario), usuario })
  } catch (error) {
    if (error.code === ERROR_PG.UNICO_DUPLICADO) throw new ApiError(409, 'Ya existe una cuenta con ese correo.')
    throw error
  }
})

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const datos = req.body ?? {}
  const email = correo(datos.email)
  if (typeof datos.password !== 'string' || datos.password === '') throw new ApiError(400, 'Falta el campo "password".')

  const { rows } = await pool.query(
    `SELECT u.id, u.nombre, u.email, r.nombre AS rol, u.password_hash AS "passwordHash"
     FROM usuarios u
     JOIN roles r ON r.id = u.rol_id
     WHERE u.email = $1`,
    [email],
  )
  const encontrado = rows[0]
  if (!encontrado || !(await bcrypt.compare(datos.password, encontrado.passwordHash))) {
    throw new ApiError(401, 'Correo o contraseña incorrectos.')
  }

  // La contraseña cifrada nunca sale en la respuesta.
  const { passwordHash: _omitido, ...usuario } = encontrado
  await registrarAuditoria(pool, req, { accion: 'LOGIN', tabla: 'usuarios', registroId: usuario.id, usuarioId: usuario.id })
  res.json({ token: crearToken(usuario), usuario })
})

// GET /api/auth/me — datos del dueño del token.
router.get('/me', requiereSesion, async (req, res) => {
  const { rows } = await pool.query(`${SELECT_USUARIO} WHERE u.id = $1`, [req.usuario.id])
  if (rows.length === 0) throw new ApiError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')
  res.json(rows[0])
})

export default router
