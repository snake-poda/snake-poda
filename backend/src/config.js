// Configuración leída de las variables de entorno (archivo .env, ver .env.example).

function requerida(nombre) {
  const valor = process.env[nombre]
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}. Copia .env.example como .env y complétala.`)
  }
  return valor
}

export const config = {
  puerto: Number(process.env.PORT) || 3000,
  databaseUrl: requerida('DATABASE_URL'),
  jwtSecret: requerida('JWT_SECRET'),
  /** Cuánto dura una sesión antes de tener que volver a iniciarla. */
  jwtDuracion: '8h',
  corsOrigenes: (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean),
}
