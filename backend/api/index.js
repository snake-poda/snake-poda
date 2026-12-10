// Punto de entrada para Vercel (funciones serverless): exporta la app de Express sin app.listen().
// En local y en Docker se sigue usando server.js.
import app from '../src/app.js'

export default app
