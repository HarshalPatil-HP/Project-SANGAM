import { sessionAccountFilter } from '../services/identity.js';
import { fault, required } from '../validators/workspace.js';

export function createWorkspaceController({ accounts, sessions, transaction, origin, ensureIndexes }) {
  return function handle(work, { auth = true, write = false, status = 200 } = {}) {
    return async (req, res, next) => {
      try {
        if (write && req.get('origin') !== origin) throw fault(403);
        await ensureIndexes();
        const run = async (options = {}) => {
          const filter = auth ? await sessionAccountFilter(sessions, req, options) : null;
          const actor = auth ? required(await accounts.findOne(filter, {
            ...options, projection: { _id: 1, role: 1 },
          }), 401) : null;
          return work(req, actor, options);
        };
        const data = write ? await transaction(run) : await run();
        if (status === 204) res.status(204).end();
        else res.status(status).json({ success: true, data });
      } catch (error) {
        next(error.code === 11000 ? fault(409) : error);
      }
    };
  };
}
