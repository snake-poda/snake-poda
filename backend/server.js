import app from './src/app.js'
import { config } from './src/config.js'

// En Express 5 esta función se llama al arrancar, o con el error si no pudo arrancar.
app.listen(config.puerto, (error) => {
  if (error?.code === 'EADDRINUSE') {
    console.error(`✗ El puerto ${config.puerto} ya está en uso: ¿hay otra terminal con la API abierta? Ciérrala o cambia PORT en .env.`)
    process.exit(1)
  }
  if (error) throw error
  console.log(`API de SNAKE PODA en http://localhost:${config.puerto}/api/salud`)
})
