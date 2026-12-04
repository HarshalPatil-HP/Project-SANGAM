export function listPagination(req, _res, next) {
  try {
    const parse = (value, fallback, maximum) => {
      if (value === undefined) return fallback;
      if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value) || Number(value) > maximum) {
        throw Object.assign(new Error('Invalid pagination'), { status: 400 });
      }
      return Number(value);
    };
    req.listLimit = parse(req.query.limit, 100, 100);
    req.listSkip = (parse(req.query.page, 1, 1000) - 1) * req.listLimit;
    next();
  } catch (error) {
    next(error);
  }
}
