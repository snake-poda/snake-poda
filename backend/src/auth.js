import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { ApiError } from './errores.js'

// Sesiones con JWT: el frontend envía "Authorization: Bearer <token>".
// Después de pasar por estos middlewares, req.usuario = { id, rol } (o null si no hay sesión).

export function crearToken(usuario) {
  return jwt.sign({ rol: usuario.rol }, config.jwtSecret, {
    subject: String(usuario.id),
    expiresIn: config.jwtDuracion,
  })
}

function leerToken(req) {
  const [tipo, token] = (req.get('Authorization') ?? '').split(' ')
  return tipo === 'Bearer' && token ? token : null
}

function verificarToken(token) {
  try {
    const datos = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    return { id: Number(datos.sub), rol: datos.rol }
  } catch {
    throw new ApiError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.')
  }
}

/** La ruta exige haber iniciado sesión. */
export function requiereSesion(req, _res, next) {
  const token = leerToken(req)
  if (!token) throw new ApiError(401, 'Debes iniciar sesión.')
  req.usuario = verificarToken(token)
  next()
}

/** La ruta funciona con o sin sesión; si hay token, debe ser válido. */
export function sesionOpcional(req, _res, next) {
  const token = leerToken(req)
  req.usuario = token ? verificarToken(token) : null
  next()
}

/** Solo deja pasar a los roles indicados. Va después de requiereSesion. */
export function requiereRol(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.usuario?.rol)) throw new ApiError(403, 'No tienes permiso para realizar esta acción.')
    next()
  }
}
