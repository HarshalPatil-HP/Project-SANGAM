import 'dotenv/config';
import { readConfig } from './config/env.js';
import { createDatabase } from './config/database.js';
import { eraseDueAccounts, sendDeadlineReminders } from './jobs/maintenance.js';

const config = readConfig(process.env);
const connection = createDatabase(config.uri, config.database);
try {
  await connection.check();
  await sendDeadlineReminders(connection);
  if (process.env.ACCOUNT_RETENTION_DAYS) {
    await eraseDueAccounts(connection, Number(process.env.ACCOUNT_RETENTION_DAYS));
  }
} finally {
  await connection.close();
}
