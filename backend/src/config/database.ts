import { Sequelize } from 'sequelize';
import path from 'path';
// Static import guarantees Vercel's Node File Trace (nft) bundler includes 'pg'
import pg from 'pg';
import { env } from './env';
import { logger } from './logger';

export const isServerlessRuntime = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);

const rawDatabaseUrl = process.env.DATABASE_URL;
export const hasConfiguredPostgres = Boolean(
  rawDatabaseUrl &&
    (rawDatabaseUrl.startsWith('postgres://') || rawDatabaseUrl.startsWith('postgresql://'))
);

export let isDbAvailable = false;

export const setDbAvailable = (available: boolean) => {
  isDbAvailable = available;
};

export const createSequelizeInstance = () => {
  // Use PostgreSQL when explicitly enabled or when a real Postgres DATABASE_URL is configured on serverless
  if (
    (process.env.USE_POSTGRES === 'true' && env.DATABASE_URL.startsWith('postgres')) ||
    (isServerlessRuntime && hasConfiguredPostgres)
  ) {
    const connectionUrl = hasConfiguredPostgres ? rawDatabaseUrl! : env.DATABASE_URL;
    logger.info('Initializing PostgreSQL Sequelize instance...');
    return new Sequelize(connectionUrl, {
      logging: false,
      dialect: 'postgres',
      dialectModule: pg,
      pool: {
        max: isServerlessRuntime ? 2 : 5,
        min: 0,
        acquire: 3000,
        idle: 10000,
      },
    });
  }

  // On serverless without DATABASE_URL, bind pure-JS pg dialect so Model.init succeeds without native sqlite3,
  // while keeping isDbAvailable = false so requests execute via stateless/in-memory fallback without connecting.
  if (isServerlessRuntime) {
    logger.info('Serverless runtime without DATABASE_URL detected; stateless fallback mode active.');
    return new Sequelize('postgres://localhost:5432/clarifyx_dev', {
      dialect: 'postgres',
      dialectModule: pg,
      logging: false,
      pool: { max: 1, min: 0, acquire: 1000, idle: 1000 },
    });
  }

  // SQLite storage for standard local Node.js environments and tests
  const storagePath = path.join(process.cwd(), 'clarifyx_dev.sqlite');
  logger.info(`Using SQLite storage at: ${storagePath}`);
  return new Sequelize({
    dialect: 'sqlite',
    storage: storagePath,
    logging: false,
  });
};

export const sequelize = createSequelizeInstance();
