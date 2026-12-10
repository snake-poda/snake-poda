// Pruebas de la API completa. Se ejecutan con "npm test" (ver scripts/probar.js),
// que prepara una base de datos temporal con los datos iniciales.

import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import jwt from 'jsonwebtoken'

const { default: app } = await import('../src/app.js')
const { pool } = await import('../src/db.js')

let servidor
let base
const tokens = {}

before(async () => {
  servidor = app.listen(0)
  await new Promise((listo) => servidor.once('listening', listo))
  base = `http://localhost:${servidor.address().port}/api`
})

after(async () => {
  await new Promise((listo) => servidor.close(listo))
  await pool.end()
})

/** Hace una petición y devuelve { status, datos, cabeceras }. */
async function pedir(metodo, ruta, { cuerpo, token, cabeceras = {} } = {}) {
  const respuesta = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  })
  const texto = await respuesta.text()
  return { status: respuesta.status, datos: texto ? JSON.parse(texto) : null, cabeceras: respuesta.headers }
}

const login = async (email, password) => (await pedir('POST', '/auth/login', { cuerpo: { email, password } })).datos.token

/** Fecha AAAA-MM-DD a "dias" de hoy (en hora local, como la API). */
function fechaDesdeHoy(dias) {
  const f = new Date()
  f.setDate(f.getDate() + dias)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

const FORMATO_CREADO_EN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/

describe('Salud y catálogo', () => {
  test('GET /salud responde ok con la base conectada', async () => {
    const r = await pedir('GET', '/salud')
    assert.equal(r.status, 200)
    assert.equal(r.datos.estado, 'ok')
    assert.equal(r.datos.baseDeDatos, 'conectada')
  })

  test('GET /escenarios devuelve los 4 escenarios con números (no texto)', async () => {
    const r = await pedir('GET', '/escenarios')
    assert.equal(r.status, 200)
    assert.equal(r.datos.length, 4)
    assert.deepEqual(r.datos[0], {
      id: 1,
      nombre: 'Eucalipto de avenida',
      especie: 'Eucalipto',
      alturaM: 25,
      diametroTroncoCm: 60,
      numRamas: 12,
      dificultad: 'alta',
    })
    assert.equal(r.datos[3].nombre, 'Jacarandá urbano', 'las tildes se conservan')
  })

  test('GET /configuraciones devuelve Básica, Estándar y Extendida en orden', async () => {
    const r = await pedir('GET', '/configuraciones')
    assert.equal(r.status, 200)
    assert.deepEqual(
      r.datos.map((c) => [c.nombre, c.numModulos, c.diametroAgarrePulg]),
      [
        ['Básica', 4, 2],
        ['Estándar', 6, 2.5],
        ['Extendida', 8, 3],
      ],
    )
  })
})

describe('Autenticación', () => {
  test('login correcto devuelve token y usuario, sin la contraseña', async () => {
    const r = await pedir('POST', '/auth/login', { cuerpo: { email: 'ADMIN@snakepoda.com', password: 'admin123' } })
    assert.equal(r.status, 200)
    assert.ok(r.datos.token)
    assert.deepEqual(r.datos.usuario, { id: 1, nombre: 'Administrador', email: 'admin@snakepoda.com', rol: 'administrador' })
    tokens.admin = r.datos.token
    tokens.operador = await login('operador@snakepoda.com', 'operador123')
    tokens.visitante = await login('cliente@demo.com', 'cliente123')
    assert.ok(tokens.operador && tokens.visitante)
  })

  test('login con contraseña incorrecta o correo inexistente → 401 con el mismo mensaje', async () => {
    const mala = await pedir('POST', '/auth/login', { cuerpo: { email: 'admin@snakepoda.com', password: 'otra' } })
    const noExiste = await pedir('POST', '/auth/login', { cuerpo: { email: 'nadie@snakepoda.com', password: 'otra' } })
    assert.equal(mala.status, 401)
    assert.equal(noExiste.status, 401)
    assert.equal(mala.datos.mensaje, 'Correo o contraseña incorrectos.')
    assert.equal(noExiste.datos.mensaje, mala.datos.mensaje)
  })

  test('login sin contraseña o con correo inválido → 400', async () => {
    assert.equal((await pedir('POST', '/auth/login', { cuerpo: { email: 'admin@snakepoda.com' } })).status, 400)
    assert.equal((await pedir('POST', '/auth/login', { cuerpo: { email: 'no-es-correo', password: 'x' } })).status, 400)
  })

  test('registro crea un visitante y ya deja la sesión iniciada', async () => {
    const r = await pedir('POST', '/auth/registro', {
      cuerpo: { nombre: '  Ana Pérez ', email: 'Ana@Correo.com', telefono: '70000000', password: 'secreto123' },
    })
    assert.equal(r.status, 201)
    assert.equal(r.datos.usuario.nombre, 'Ana Pérez', 'recorta espacios y conserva tildes')
    assert.equal(r.datos.usuario.email, 'ana@correo.com', 'guarda el correo en minúsculas')
    assert.equal(r.datos.usuario.rol, 'visitante')
    assert.equal(r.datos.usuario.passwordHash, undefined)
    tokens.ana = r.datos.token
    assert.ok(await login('ana@correo.com', 'secreto123'), 'puede volver a entrar con su contraseña')
  })

  test('registro con correo repetido (aunque cambien mayúsculas) → 409', async () => {
    const r = await pedir('POST', '/auth/registro', { cuerpo: { nombre: 'Otra Ana', email: 'ANA@correo.com', password: 'secreto123' } })
    assert.equal(r.status, 409)
    assert.equal(r.datos.mensaje, 'Ya existe una cuenta con ese correo.')
  })

  test('registro con datos inválidos → 400', async () => {
    const casos = [
      { nombre: 'Ana', email: 'x@correo.com', password: '123' }, // contraseña corta
      { nombre: 'Ana', email: 'x@correo.com', password: 'ñ'.repeat(40) }, // 80 bytes: excede el límite de bcrypt
      { nombre: 'A', email: 'x@correo.com', password: 'secreto123' }, // nombre corto
      { nombre: 'Ana', email: 'sin-arroba', password: 'secreto123' },
      { email: 'x@correo.com', password: 'secreto123' }, // falta nombre
    ]
    for (const cuerpo of casos) {
      const r = await pedir('POST', '/auth/registro', { cuerpo })
      assert.equal(r.status, 400, JSON.stringify(cuerpo))
      assert.ok(r.datos.mensaje)
    }
  })

  test('GET /auth/me devuelve el usuario del token', async () => {
    const r = await pedir('GET', '/auth/me', { token: tokens.visitante })
    assert.equal(r.status, 200)
    assert.deepEqual(r.datos, { id: 3, nombre: 'Cliente Demo', email: 'cliente@demo.com', rol: 'visitante' })
  })

  test('GET /auth/me rechaza: sin token, token falso, vencido o firmado con otra clave → 401', async () => {
    const vencido = jwt.sign({ rol: 'administrador', exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET, {
      subject: '1',
    })
    const otraClave = jwt.sign({ rol: 'administrador' }, 'clave-equivocada', { subject: '1' })
    for (const token of [undefined, 'abc.def.ghi', vencido, otraClave]) {
      assert.equal((await pedir('GET', '/auth/me', { token })).status, 401)
    }
  })
})

describe('Simulaciones', () => {
  test('sin sesión se registra sin usuario', async () => {
    const r = await pedir('POST', '/simulaciones', {
      cuerpo: { escenarioId: 3, configuracionId: 2, ramasCortadas: 1, duracionS: 42 },
    })
    assert.equal(r.status, 201)
    assert.equal(r.datos.usuarioId, null)
    assert.equal(r.datos.escenarioNombre, 'Molle de plaza')
    assert.equal(r.datos.configuracionNombre, 'Estándar')
    assert.equal(r.datos.exitosa, true, 'exitosa es true por defecto')
    assert.match(r.datos.creadoEn, FORMATO_CREADO_EN)
  })

  test('con sesión queda a nombre del usuario', async () => {
    const r = await pedir('POST', '/simulaciones', {
      token: tokens.visitante,
      cuerpo: { escenarioId: 1, configuracionId: 3, ramasCortadas: 1, duracionS: 55, exitosa: false },
    })
    assert.equal(r.status, 201)
    assert.equal(r.datos.usuarioId, 3)
    assert.equal(r.datos.usuarioNombre, 'Cliente Demo')
    assert.equal(r.datos.exitosa, false)
  })

  test('escenario o configuración inexistente → 400', async () => {
    const r = await pedir('POST', '/simulaciones', { cuerpo: { escenarioId: 99, configuracionId: 1, ramasCortadas: 1, duracionS: 10 } })
    assert.equal(r.status, 400)
    assert.equal(r.datos.mensaje, 'El escenario o la configuración indicada no existe.')
  })

  test('token válido de un usuario que ya no existe → 401', async () => {
    const fantasma = jwt.sign({ rol: 'visitante' }, process.env.JWT_SECRET, { subject: '9999' })
    const r = await pedir('POST', '/simulaciones', {
      token: fantasma,
      cuerpo: { escenarioId: 1, configuracionId: 1, ramasCortadas: 1, duracionS: 10 },
    })
    assert.equal(r.status, 401)
  })

  test('datos inválidos → 400', async () => {
    const casos = [
      { escenarioId: 'uno', configuracionId: 1, ramasCortadas: 1, duracionS: 10 },
      { escenarioId: 1, configuracionId: 1, ramasCortadas: -1, duracionS: 10 },
      { escenarioId: 1, configuracionId: 1, ramasCortadas: 1, duracionS: 1.5 },
      { escenarioId: 1, configuracionId: 1, ramasCortadas: 1, duracionS: 10, exitosa: 'si' },
      { configuracionId: 1, ramasCortadas: 1, duracionS: 10 },
    ]
    for (const cuerpo of casos) {
      assert.equal((await pedir('POST', '/simulaciones', { cuerpo })).status, 400, JSON.stringify(cuerpo))
    }
  })

  test('historial: el visitante solo ve las suyas', async () => {
    const r = await pedir('GET', '/simulaciones', { token: tokens.visitante })
    assert.equal(r.status, 200)
    assert.ok(r.datos.length >= 1)
    assert.ok(r.datos.every((s) => s.usuarioId === 3))
  })

  test('historial: administrador y operador ven todas y pueden filtrar por escenario', async () => {
    const todas = await pedir('GET', '/simulaciones', { token: tokens.admin })
    assert.equal(todas.status, 200)
    assert.equal(todas.datos.length, 2)

    const filtradas = await pedir('GET', '/simulaciones?escenario=3', { token: tokens.operador })
    assert.equal(filtradas.status, 200)
    assert.deepEqual(
      filtradas.datos.map((s) => s.escenarioId),
      [3],
    )
  })

  test('historial: sin sesión → 401; filtro inválido → 400', async () => {
    assert.equal((await pedir('GET', '/simulaciones')).status, 401)
    assert.equal((await pedir('GET', '/simulaciones?escenario=abc', { token: tokens.admin })).status, 400)
  })
})

describe('Solicitudes de demostración', () => {
  const fechaFutura = fechaDesdeHoy(30)
  let idSolicitud

  test('una organización envía su solicitud (sin sesión) y queda pendiente', async () => {
    const r = await pedir('POST', '/solicitudes', {
      cuerpo: {
        organizacion: 'GAMLP Áreas Verdes',
        tipo: 'municipio',
        ciudad: 'La Paz',
        email: 'Verdes@LaPaz.bo',
        fechaPreferida: fechaFutura,
        mensaje: 'Queremos ver una demostración.',
      },
    })
    assert.equal(r.status, 201)
    assert.equal(r.datos.organizacion, 'GAMLP Áreas Verdes')
    assert.equal(r.datos.email, 'verdes@lapaz.bo')
    assert.equal(r.datos.telefono, null)
    assert.equal(r.datos.fechaPreferida, fechaFutura, 'la fecha vuelve igual, sin desfase de zona horaria')
    assert.equal(r.datos.estado, 'pendiente')
    idSolicitud = r.datos.id
  })

  test('basta con un teléfono y la fecha es opcional', async () => {
    const r = await pedir('POST', '/solicitudes', {
      token: tokens.visitante,
      cuerpo: { organizacion: 'Finca El Molle', tipo: 'agricultor', telefono: '71234567' },
    })
    assert.equal(r.status, 201)
    assert.equal(r.datos.fechaPreferida, null)
  })

  test('datos inválidos → 400', async () => {
    const valida = { organizacion: 'Finca', tipo: 'agricultor', telefono: '71234567' }
    const casos = [
      { organizacion: 'Finca', tipo: 'agricultor' }, // sin teléfono ni correo
      { ...valida, tipo: 'otro' },
      { ...valida, fechaPreferida: fechaDesdeHoy(-1) }, // en el pasado
      { ...valida, fechaPreferida: '2030-02-30' }, // no existe
      { ...valida, fechaPreferida: '15/12/2030' }, // formato incorrecto
      { ...valida, email: 'sin-arroba' },
      { ...valida, organizacion: undefined },
    ]
    for (const cuerpo of casos) {
      const r = await pedir('POST', '/solicitudes', { cuerpo })
      assert.equal(r.status, 400, JSON.stringify(cuerpo))
      assert.ok(r.datos.mensaje)
    }
  })

  test('listar: solo administrador y operador', async () => {
    assert.equal((await pedir('GET', '/solicitudes')).status, 401)
    assert.equal((await pedir('GET', '/solicitudes', { token: tokens.visitante })).status, 403)
    const r = await pedir('GET', '/solicitudes', { token: tokens.operador })
    assert.equal(r.status, 200)
    assert.equal(r.datos.length, 2)
  })

  test('cambiar estado: solo el administrador', async () => {
    const cuerpo = { estado: 'confirmada' }
    assert.equal((await pedir('PATCH', `/solicitudes/${idSolicitud}/estado`, { token: tokens.operador, cuerpo })).status, 403)

    const r = await pedir('PATCH', `/solicitudes/${idSolicitud}/estado`, { token: tokens.admin, cuerpo })
    assert.equal(r.status, 200)
    assert.equal(r.datos.estado, 'confirmada')

    const pendientes = await pedir('GET', '/solicitudes?estado=pendiente', { token: tokens.admin })
    assert.ok(pendientes.datos.every((s) => s.estado === 'pendiente'))
    assert.ok(!pendientes.datos.some((s) => s.id === idSolicitud))
  })

  test('cambiar estado: inexistente → 404, estado inválido → 400', async () => {
    assert.equal((await pedir('PATCH', '/solicitudes/999/estado', { token: tokens.admin, cuerpo: { estado: 'realizada' } })).status, 404)
    assert.equal(
      (await pedir('PATCH', `/solicitudes/${idSolicitud}/estado`, { token: tokens.admin, cuerpo: { estado: 'aprobadísima' } })).status,
      400,
    )
    assert.equal((await pedir('PATCH', '/solicitudes/abc/estado', { token: tokens.admin, cuerpo: { estado: 'realizada' } })).status, 400)
  })
})

describe('Errores generales y CORS', () => {
  test('JSON mal formado → 400 con mensaje', async () => {
    const r = await pedir('POST', '/auth/login', { cuerpo: '{malo' })
    assert.equal(r.status, 400)
    assert.equal(r.datos.mensaje, 'El cuerpo de la petición no es un JSON válido.')
  })

  test('ruta inexistente → 404 con mensaje', async () => {
    const r = await pedir('GET', '/no-existe')
    assert.equal(r.status, 404)
    assert.ok(r.datos.mensaje)
  })

  test('CORS permite el frontend y no otros orígenes', async () => {
    const preflight = (origen) =>
      pedir('OPTIONS', '/simulaciones', {
        cabeceras: {
          Origin: origen,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      })
    const permitido = await preflight('http://localhost:5173')
    assert.equal(permitido.status, 204)
    assert.equal(permitido.cabeceras.get('access-control-allow-origin'), 'http://localhost:5173')
    assert.match(permitido.cabeceras.get('access-control-allow-headers'), /Authorization/)

    const ajeno = await preflight('http://sitio-malicioso.com')
    assert.equal(ajeno.cabeceras.get('access-control-allow-origin'), null)
  })

  test('no revela que el servidor usa Express', async () => {
    const r = await pedir('GET', '/salud')
    assert.equal(r.cabeceras.get('x-powered-by'), null)
  })
})

describe('Auditoría (tabla auditoria)', () => {
  test('cada acción quedó registrada con su usuario e IP', async () => {
    const { rows } = await pool.query(
      `SELECT accion, tabla_afectada AS tabla, usuario_id AS usuario, ip_origen AS ip FROM auditoria ORDER BY id`,
    )
    const resumen = rows.map((f) => `${f.accion} ${f.tabla}`)
    for (const esperado of ['LOGIN usuarios', 'REGISTRO usuarios', 'CREAR simulaciones', 'CREAR solicitudes_demo', 'ACTUALIZAR solicitudes_demo']) {
      assert.ok(resumen.includes(esperado), `falta "${esperado}"`)
    }
    assert.ok(rows.every((f) => f.ip), 'todas tienen IP de origen')
    assert.ok(rows.some((f) => f.accion === 'ACTUALIZAR' && f.usuario === 1), 'el cambio de estado lo hizo el administrador')
  })

  test('las operaciones rechazadas no dejan registros ni datos a medias', async () => {
    const { rows } = await pool.query(`
      SELECT (SELECT COUNT(*) FROM simulaciones)::int     AS simulaciones,
             (SELECT COUNT(*) FROM solicitudes_demo)::int AS solicitudes,
             (SELECT COUNT(*) FROM organizaciones)::int   AS organizaciones,
             (SELECT COUNT(*) FROM auditoria WHERE accion = 'CREAR' AND tabla_afectada = 'simulaciones')::int AS auditadas`)
    assert.deepEqual(rows[0], { simulaciones: 2, solicitudes: 2, organizaciones: 2, auditadas: 2 })
  })
})
