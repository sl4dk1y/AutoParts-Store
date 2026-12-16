const express = require('express');
const cors = require('cors');
const createAuthRouter = require('./routes/auth');
const { createAuth, requireAdmin, csrf } = require('./lib/auth');
const createItemsRouter = require('./routes/items');
const createProvidersRouter = require('./routes/providers');
const createDeliveriesRouter = require('./routes/deliveries');
const createPriceHistoryRouter = require('./routes/price-history');
const createCarsRouter = require('./routes/cars');
const { HttpError } = require('./lib/validation');
const { asyncRoute, handleError, sendError } = require('./lib/http');

function createApp({ pool, clientOrigin = 'http://localhost:3001' }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || origin === clientOrigin),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Requested-With']
  }));
  app.use(csrf(clientOrigin));
  app.use(express.json({ limit: '100kb' }));
  const auth = createAuth();
  app.use(auth.identify);
  app.use('/api/auth', createAuthRouter(pool, auth));

  app.get('/api/health', asyncRoute(async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'available' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  }));

  // Только безопасные представления каталога доступны без входа.
  app.use('/api/items', (req, res, next) => {
    const publicList = req.method === 'GET' && req.path === '/';
    const publicCard = req.method === 'GET' && /^\/[^/]+\/?$/.test(req.path) && req.query.view === 'storefront';
    return publicList || publicCard ? next() : requireAdmin(req, res, next);
  }, createItemsRouter(pool));
  app.use('/api/providers', requireAdmin, createProvidersRouter(pool));
  app.use('/api/deliveries', requireAdmin, createDeliveriesRouter(pool));
  app.use('/api/price-history', requireAdmin, createPriceHistoryRouter(pool));
  app.use('/api/cars', (req, res, next) => req.method === 'GET' ? next() : requireAdmin(req, res, next), createCarsRouter(pool));

  app.use('/api', (req, res) => sendError(res, new HttpError(404, 'NOT_FOUND', 'Маршрут не найден.')));
  app.use(handleError);
  return app;
}

module.exports = { createApp };
