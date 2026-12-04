import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

// GET /api/salud — ¿la API está viva y conectada a la base de datos?
router.get('/', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ estado: 'ok', baseDeDatos: 'conectada', hora: new Date().toISOString() })
  } catch (error) {
    console.error('Sin conexión a la base de datos:', error.message)
    res.status(503).json({ estado: 'error', baseDeDatos: 'sin conexión', mensaje: 'No hay conexión con la base de datos.' })
  }
})

export default router
