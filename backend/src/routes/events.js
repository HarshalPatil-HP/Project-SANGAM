import { Router } from 'express';

const modes = ['In-person', 'Hybrid', 'Online'];
const queryKeys = ['q', 'city', 'mode', 'page', 'limit'];

function invalidInput() {
  return Object.assign(new Error('Invalid event input'), { status: 400 });
}

function pageNumber(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,4}$/.test(value) || Number(value) > max) {
    throw invalidInput();
  }
  return Number(value);
}

export function createEventRouter(events) {
  const router = Router();
  router.get('/', async (req, res, next) => {
    try {
      for (const [key, value] of Object.entries(req.query)) {
        if (!queryKeys.includes(key) || typeof value !== 'string' || value.length > 100) throw invalidInput();
      }
      const { q, city, mode } = req.query;
      if (mode !== undefined && !modes.includes(mode)) throw invalidInput();
      const page = pageNumber(req.query.page, 1, 1000);
      const limit = pageNumber(req.query.limit, 20, 50);
      const records = await events.list({ q: q?.trim(), city: city?.trim(), mode, page, limit });
      res.json({ success: true, data: { items: records.slice(0, limit), page, limit, hasNext: records.length > limit } });
    } catch (error) {
      next(error);
    }
  });
  router.get('/:id', async (req, res, next) => {
    try {
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(req.params.id)) throw invalidInput();
      const event = await events.findById(req.params.id);
      if (!event) return next(Object.assign(new Error('Event unavailable'), { status: 404 }));
      res.json({ success: true, data: event });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
