const express = require('express');
const cors = require('cors');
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
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type']
  }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', asyncRoute(async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'available' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  }));

  app.use('/api/items', createItemsRouter(pool));
  app.use('/api/providers', createProvidersRouter(pool));
  app.use('/api/deliveries', createDeliveriesRouter(pool));
  app.use('/api/price-history', createPriceHistoryRouter(pool));
  app.use('/api/cars', createCarsRouter(pool));

  app.use('/api', (req, res) => sendError(res, new HttpError(404, 'NOT_FOUND', 'Маршрут не найден.')));
  app.use(handleError);
  return app;
}

module.exports = { createApp };
