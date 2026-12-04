const fault = (status) => Object.assign(new Error('Workspace request failed'), { status });
function required(record, status = 404) {
  if (!record) throw fault(status);
  return record;
}
function id(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,80}$/.test(value)) throw fault(400);
  return value;
}
function label(value, max, min = 1) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min) throw fault(400);
  return value.trim();
}
function positive(value, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw fault(400);
  return value;
}
function secureUrl(value) {
  try {
    const url = new URL(label(value, 2048));
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // Use the same validation response for invalid or unsupported URLs.
  }
  throw fault(400);
}
function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) throw fault(400);
  const date = new Date(value);
  if (!Number.isFinite(+date)) throw fault(400);
  const normalized = date.toISOString();
  if (value !== normalized && value !== normalized.replace('.000Z', 'Z')) throw fault(400);
  return normalized;
}

export { fault, required, id, label, positive, secureUrl, isoDate };
