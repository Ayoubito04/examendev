import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.routes.js';
import perfilRoutes from './routes/perfil.routes.js';
import catalogoRoutes from './routes/catalogo.routes.js';
import partidasRoutes from './routes/partidas.routes.js';
import statsRoutes from './routes/stats.routes.js';
import rankingRoutes from './routes/ranking.routes.js';
import studioRoutes from './routes/studio.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { asegurarBaseDeDatosLista } from './db/init.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const ES_PRODUCCION = process.env.NODE_ENV === 'production';

// CORS restringido a CORS_ORIGIN si está definido en .env (separado por comas)
const origenesPermitidos = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors(
    origenesPermitidos.length > 0
      ? {
          origin(origin, callback) {
            if (!origin || origenesPermitidos.includes(origin)) {
              return callback(null, true);
            }
            return callback(new Error('Origen no permitido por CORS'));
          },
          credentials: true,
        }
      : undefined
  )
);
app.use(express.json({ limit: '1mb' }));

// Endpoint de salud del servidor
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', servicio: 'ExamenDev API' });
});

// Rutas del Contrato entre Backend y Frontend
// Se exponen tanto en la raíz (/ranking, /stats/temas, /respuestas, /perfil) como bajo /api/...
const apiRouter = express.Router();
apiRouter.use('/auth', authRoutes);
apiRouter.use('/', perfilRoutes);
apiRouter.use('/stats', statsRoutes);
apiRouter.use('/ranking', rankingRoutes);
if (!ES_PRODUCCION) {
  apiRouter.use('/studio', studioRoutes);
}
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/', catalogoRoutes);
apiRouter.use('/', partidasRoutes);

app.use('/', apiRouter);
app.use('/api', apiRouter);

// Manejador de errores global para middlewares async (next(err))
app.use((err, _req, res, _next) => {
  console.error('Error no controlado en Express:', err);
  return res.status(500).json({
    mensaje: 'Error interno del servidor.',
    error: 'Error interno del servidor.',
  });
});

app.listen(PORT, async () => {
  console.log(`🚀 Servidor Backend de ExamenDev escuchando en http://localhost:${PORT}`);
  await asegurarBaseDeDatosLista();
});
