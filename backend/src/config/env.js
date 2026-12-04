export function readConfig(env) {
  const port = Number(env.PORT ?? env.API_PORT ?? 4000);
  const uri = env.MONGODB_URI?.trim();
  const database = env.MONGODB_DATABASE?.trim() || 'hackadda';
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be a valid TCP port');
  }
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI must be a MongoDB connection string');
  }
  return { port, uri, database };
}
