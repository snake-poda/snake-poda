import pg from 'pg'
import { config } from './config.js'

// Por defecto, pg entrega algunos tipos como texto. Los convertimos para que el JSON salga limpio:
pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat) // 25.00 → 25 (número, no "25.00")
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => parseInt(v, 10)) // COUNT(*) y bigserial → número
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v) // fecha "AAAA-MM-DD" tal cual, sin zona horaria
// Las columnas creado_en son "timestamp" sin zona horaria: se devuelven tal como las guardó PostgreSQL
// ("AAAA-MM-DDTHH:mm:ss", hora del servidor de BD). Si pg las convirtiera, saldrían desplazadas varias horas.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, (v) => v.replace(' ', 'T'))

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 5,
  // Si la base no responde en 5 s, la petición falla con error en vez de quedarse esperando para siempre.
  connectionTimeoutMillis: 5000,
})

// Sin este manejador, si PostgreSQL se reinicia o corta una conexión inactiva, se cae toda la API.
pool.on('error', (error) => {
  console.error('Se perdió una conexión con PostgreSQL:', error.message)
})

/** Ejecuta varias consultas como una sola transacción: o se guardan todas o ninguna. */
export async function transaccion(trabajo) {
  const cliente = await pool.connect()
  try {
    await cliente.query('BEGIN')
    const resultado = await trabajo(cliente)
    await cliente.query('COMMIT')
    return resultado
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    cliente.release()
  }
}

/** Códigos de error de PostgreSQL que la API traduce a mensajes para el usuario. */
export const ERROR_PG = {
  UNICO_DUPLICADO: '23505',
  LLAVE_FORANEA: '23503',
}
