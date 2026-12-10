import cors from 'cors'
import express from 'express'
import { config } from './config.js'
import { manejarErrores, rutaNoEncontrada } from './errores.js'
import auth from './rutas/auth.js'
import catalogo from './rutas/catalogo.js'
import salud from './rutas/salud.js' 
import simulaciones from './rutas/simulaciones.js'
import solicitudes from './rutas/solicitudes.js'

const app = express()

app.disable('x-powered-by')
// Detrás de Cloudflare y Vercel: así req.ip es la IP real del cliente y la auditoría la guarda bien.
app.set('trust proxy', true)
app.use(
  cors({
    origin: config.corsOrigenes,
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
)
app.use(express.json({ limit: '20kb' }))

app.use('/api/salud', salud)
app.use('/api/auth', auth)
app.use('/api', catalogo)
app.use('/api/simulaciones', simulaciones)
app.use('/api/solicitudes', solicitudes)

app.use(rutaNoEncontrada)
app.use(manejarErrores)

export default app
