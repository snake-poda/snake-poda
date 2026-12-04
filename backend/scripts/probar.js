// npm test — Prueba la API completa contra una base de datos TEMPORAL y desechable.
//
// 1. Crea un PostgreSQL temporal en la carpeta .pgprueba (puerto 5499), separado de cualquier
//    otro PostgreSQL de la máquina: no usa ni toca sus bases.
// 2. Crea las tablas y los datos iniciales con el mismo "db:init" del proyecto.
// 3. Corre las pruebas de test/ y al final apaga y borra la base temporal.
//
// Necesita los programas de PostgreSQL (initdb, pg_ctl, psql). Si no están en el PATH,
// indica su carpeta en la variable PG_BIN (en Windows se busca la instalación estándar).

import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATOS = path.join(RAIZ, '.pgprueba')
const PUERTO = process.env.PRUEBA_PUERTO ?? '5499'
const USUARIO = 'snakepoda'
const URL_BASE = `postgresql://${USUARIO}@localhost:${PUERTO}`

function carpetaPostgres() {
  if (process.env.PG_BIN) return process.env.PG_BIN
  if (process.platform === 'win32') {
    for (const version of ['18', '17', '16', '15']) {
      const carpeta = `C:\\Program Files\\PostgreSQL\\${version}\\bin`
      if (existsSync(carpeta)) return carpeta
    }
  }
  return '' // se buscarán en el PATH
}
const BIN = carpetaPostgres()
const programa = (nombre) => (BIN ? path.join(BIN, nombre) : nombre)

/**
 * silencioso: captura la salida y solo la muestra si el comando falla.
 * ignorar: descarta la salida. Necesario para "pg_ctl start": el servidor que arranca hereda
 * la salida, y si estuviera capturada, Node esperaría para siempre a que se cierre.
 */
function ejecutar(comando, args, { silencioso = false, ignorar = false, env } = {}) {
  const stdio = ignorar ? 'ignore' : silencioso ? 'pipe' : 'inherit'
  const r = spawnSync(comando, args, { stdio, env: { ...process.env, ...env } })
  if (r.error?.code === 'ENOENT') {
    throw new Error(`No se encontró "${path.basename(comando)}". Define PG_BIN con la carpeta bin de PostgreSQL.`)
  }
  if (r.error) throw r.error
  if (r.status !== 0 && silencioso) process.stderr.write(r.stderr ?? '')
  return r.status
}

function apagarYBorrar() {
  if (!existsSync(DATOS)) return
  ejecutar(programa('pg_ctl'), ['-D', DATOS, '-m', 'fast', '-w', 'stop'], { ignorar: true })
  // Windows tarda un momento en liberar los archivos del servidor recién apagado.
  rmSync(DATOS, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}

let resultado = 1
try {
  apagarYBorrar() // por si quedó una base temporal de una prueba interrumpida

  console.log(`▶ Creando PostgreSQL temporal en .pgprueba (puerto ${PUERTO})…`)
  if (ejecutar(programa('initdb'), ['-D', DATOS, '-U', USUARIO, '--auth=trust', '-E', 'UTF8', '--locale=C'], { silencioso: true }) !== 0) {
    throw new Error('initdb falló.')
  }
  const opciones = `-p ${PUERTO} -c listen_addresses=localhost`
  if (ejecutar(programa('pg_ctl'), ['-D', DATOS, '-o', opciones, '-l', path.join(DATOS, 'servidor.log'), '-w', 'start'], { ignorar: true }) !== 0) {
    throw new Error(`No arrancó el PostgreSQL temporal. ¿El puerto ${PUERTO} está ocupado? Usa otro con PRUEBA_PUERTO.`)
  }
  ejecutar(programa('psql'), ['-q', '-d', `${URL_BASE}/postgres`, '-c', 'CREATE DATABASE snakepoda'], { silencioso: true })

  const env = { DATABASE_URL: `${URL_BASE}/snakepoda`, JWT_SECRET: randomBytes(32).toString('hex') }
  if (ejecutar(process.execPath, [path.join(RAIZ, 'scripts', 'db.js'), 'init'], { env }) !== 0) {
    throw new Error('db:init falló.')
  }

  console.log('▶ Ejecutando pruebas…\n')
  const pruebas = path.join(RAIZ, 'test', 'api.test.js')
  resultado = ejecutar(process.execPath, ['--test', '--test-reporter=spec', pruebas], { env })
} catch (error) {
  console.error(`✗ ${error.message}`)
} finally {
  apagarYBorrar()
  console.log('\n▶ Base temporal apagada y borrada.')
}
process.exit(resultado)
