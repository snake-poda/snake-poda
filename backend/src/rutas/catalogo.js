import { Router } from 'express'
import { pool } from '../db.js'

// Datos de solo lectura para la simulación 3D. Son públicos: no requieren sesión.
const router = Router()

// GET /api/escenarios — árboles disponibles para simular.
router.get('/escenarios', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT id, nombre, especie,
           altura_m           AS "alturaM",
           diametro_tronco_cm AS "diametroTroncoCm",
           num_ramas          AS "numRamas",
           dificultad
    FROM escenarios
    ORDER BY id`)
  res.json(rows)
})

// GET /api/configuraciones — configuraciones modulares del robot (Básica, Estándar, Extendida).
router.get('/configuraciones', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT id, nombre,
           num_modulos          AS "numModulos",
           longitud_m           AS "longitudM",
           diametro_agarre_pulg AS "diametroAgarrePulg",
           fuerza_corte_n       AS "fuerzaCorteN"
    FROM configuraciones_robot
    ORDER BY num_modulos`)
  res.json(rows)
})

export default router
