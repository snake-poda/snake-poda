// Prepara y verifica la base de datos de SNAKE PODA.
//
//   npm run db:init       Crea las tablas (sql/01_esquema.sql) y carga los datos iniciales (sql/02_datos.sql).
//   npm run db:verificar  Ejecuta las pruebas de QA de la guía (sql/03_verificacion.sql).
//
// Medidas de seguridad, para no tocar bases de otros proyectos del mismo servidor:
//   - Solo trabaja sobre una base cuyo nombre empiece con "snakepoda".
//   - Si la base ya tiene tablas que no son de SNAKE PODA, se detiene sin hacer nada.
//   - Nunca borra nada (no hay DROP ni DELETE). Si las tablas ya existen, no hace nada.

import { readFile } from 'node:fs/promises'
import pg from 'pg'

const TABLAS = [
  'roles',
  'usuarios',
  'organizaciones',
  'escenarios',
  'configuraciones_robot',
  'simulaciones',
  'solicitudes_demo',
  'auditoria',
]

function salir(mensaje) {
  console.error(`✗ ${mensaje}`)
  process.exit(1)
}

function conexion() {
  const url = process.env.DATABASE_URL
  if (!url) salir('Falta DATABASE_URL. Copia .env.example como .env y complétala.')
  const nombreBase = decodeURIComponent(new URL(url).pathname.slice(1))
  if (!nombreBase.startsWith('snakepoda')) {
    salir(`Por seguridad, este script solo trabaja sobre la base "snakepoda" y DATABASE_URL apunta a "${nombreBase}".`)
  }
  return { url, nombreBase }
}

const leerSql = (archivo) => readFile(new URL(`../sql/${archivo}`, import.meta.url), 'utf8')

async function tablasExistentes(cliente) {
  const { rows } = await cliente.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  )
  return rows.map((r) => r.table_name)
}

async function init(cliente, nombreBase) {
  const existentes = await tablasExistentes(cliente)
  const ajenas = existentes.filter((t) => !TABLAS.includes(t))
  if (ajenas.length) salir(`La base "${nombreBase}" tiene tablas que no son de SNAKE PODA (${ajenas.join(', ')}). No se hizo nada.`)
  if (existentes.length) {
    console.log(`✓ La base "${nombreBase}" ya estaba inicializada (${existentes.length} tablas). No se cambió nada.`)
    return
  }

  // Todo en una transacción: si algo falla, la base queda como estaba.
  await cliente.query('BEGIN')
  try {
    await cliente.query(await leerSql('01_esquema.sql'))
    await cliente.query(await leerSql('02_datos.sql'))
    await cliente.query('COMMIT')
  } catch (error) {
    await cliente.query('ROLLBACK')
    throw error
  }
  console.log(`✓ Tablas creadas y datos iniciales cargados en "${nombreBase}".`)
}

async function verificar(cliente) {
  console.log('Filas por tabla:')
  for (const tabla of TABLAS) {
    const { rows } = await cliente.query(`SELECT COUNT(*)::int AS n FROM ${tabla}`)
    console.log(`  ${tabla.padEnd(22)} ${rows[0].n}`)
  }

  const { rows } = await cliente.query(`
    SELECT s.id, e.especie, e.altura_m, c.nombre AS configuracion, s.ramas_cortadas, s.duracion_s, s.exitosa
    FROM simulaciones s
    JOIN escenarios e ON e.id = s.escenario_id
    JOIN configuraciones_robot c ON c.id = s.configuracion_id
    ORDER BY s.creado_en DESC`)
  console.log(`\n✓ SELECT con JOIN: ${rows.length} simulaciones encontradas.`)
  if (rows.length) console.table(rows.slice(0, 10))

  // La inserción debe fallar por la llave foránea. Se hace dentro de una transacción que se deshace siempre.
  await cliente.query('BEGIN')
  try {
    await cliente.query('INSERT INTO simulaciones (escenario_id, configuracion_id, duracion_s) VALUES (99, 1, 10)')
    console.log('✗ El INSERT con escenario 99 NO falló: la llave foránea no está activa.')
    process.exitCode = 1
  } catch (error) {
    if (error.code !== '23503') throw error
    console.log('✓ El INSERT con escenario 99 falló por la llave foránea, como se esperaba.')
  } finally {
    await cliente.query('ROLLBACK')
  }
}

const comando = process.argv[2]
if (!['init', 'verificar'].includes(comando)) salir('Uso: node scripts/db.js init | verificar')

const { url, nombreBase } = conexion()
const cliente = new pg.Client({ connectionString: url })
try {
  await cliente.connect()
  if (comando === 'init') await init(cliente, nombreBase)
  else await verificar(cliente)
} catch (error) {
  salir(error.message)
} finally {
  await cliente.end()
}
