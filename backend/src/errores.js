/** Error con código HTTP y un mensaje que se le muestra al usuario. */
export class ApiError extends Error {
  constructor(status, mensaje) {
    super(mensaje)
    this.status = status
  }
}

export function rutaNoEncontrada(_req, res) {
  res.status(404).json({ mensaje: 'La ruta solicitada no existe.' })
}

/**
 * Toda respuesta de error tiene la forma { "mensaje": "..." } (ver API.md).
 * Express reconoce el manejador de errores porque tiene 4 parámetros: no quitar _next.
 */
export function manejarErrores(error, _req, res, _next) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({ mensaje: error.message })
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'El cuerpo de la petición no es un JSON válido.' })
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ mensaje: 'Los datos enviados son demasiado grandes.' })
  }
  // Otros errores al leer la petición (codificación no soportada, etc.).
  if (error.type && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ mensaje: 'La petición no es válida.' })
  }
  console.error(error)
  res.status(500).json({ mensaje: 'Ocurrió un error en el servidor. Intenta de nuevo más tarde.' })
}
