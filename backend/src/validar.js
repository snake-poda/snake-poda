import { ApiError } from './errores.js'

// Validaciones pequeñas para los datos que llegan en las peticiones.
// Cada función devuelve el valor limpio o lanza un error 400 con un mensaje claro.

const invalido = (mensaje) => new ApiError(400, mensaje)

function vacio(valor) {
  return valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')
}

export function texto(valor, campo, { requerido = true, min = 1, max = 255 } = {}) {
  if (vacio(valor)) {
    if (requerido) throw invalido(`Falta el campo "${campo}".`)
    return null
  }
  if (typeof valor !== 'string') throw invalido(`El campo "${campo}" debe ser texto.`)
  const limpio = valor.trim()
  if (limpio.length < min) throw invalido(`El campo "${campo}" debe tener al menos ${min} caracteres.`)
  if (limpio.length > max) throw invalido(`El campo "${campo}" admite como máximo ${max} caracteres.`)
  return limpio
}

export function correo(valor, campo = 'email', { requerido = true } = {}) {
  const limpio = texto(valor, campo, { requerido, max: 120 })
  if (limpio === null) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio)) throw invalido('El correo electrónico no es válido.')
  return limpio.toLowerCase()
}

export function entero(valor, campo, { requerido = true, min = 0, max = 2_147_483_647 } = {}) {
  if (vacio(valor)) {
    if (requerido) throw invalido(`Falta el campo "${campo}".`)
    return null
  }
  const numero = typeof valor === 'string' ? Number(valor) : valor
  if (!Number.isInteger(numero)) throw invalido(`El campo "${campo}" debe ser un número entero.`)
  if (numero < min || numero > max) throw invalido(`El campo "${campo}" debe estar entre ${min} y ${max}.`)
  return numero
}

export function booleano(valor, campo, { porDefecto }) {
  if (valor === undefined || valor === null) return porDefecto
  if (typeof valor !== 'boolean') throw invalido(`El campo "${campo}" debe ser true o false.`)
  return valor
}

/** Fecha en formato AAAA-MM-DD. */
export function fecha(valor, campo, { requerido = true } = {}) {
  const limpio = texto(valor, campo, { requerido, max: 10 })
  if (limpio === null) return null
  const real = new Date(`${limpio}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio) || Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== limpio) {
    throw invalido(`El campo "${campo}" debe ser una fecha con formato AAAA-MM-DD.`)
  }
  return limpio
}

export function opcion(valor, campo, opciones, { requerido = true } = {}) {
  const limpio = texto(valor, campo, { requerido })
  if (limpio === null) return null
  if (!opciones.includes(limpio)) {
    throw invalido(`El campo "${campo}" debe ser uno de: ${opciones.join(', ')}.`)
  }
  return limpio
}
