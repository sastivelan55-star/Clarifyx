"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sequelize = exports.createSequelizeInstance = exports.setDbAvailable = exports.isDbAvailable = exports.hasConfiguredPostgres = exports.isServerlessRuntime = void 0;
const sequelize_1 = require("sequelize");
const path_1 = __importDefault(require("path"));
// Static import guarantees Vercel's Node File Trace (nft) bundler includes 'pg'
const pg_1 = __importDefault(require("pg"));
const env_1 = require("./env");
const logger_1 = require("./logger");
exports.isServerlessRuntime = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const rawDatabaseUrl = process.env.DATABASE_URL;
exports.hasConfiguredPostgres = Boolean(rawDatabaseUrl &&
    (rawDatabaseUrl.startsWith('postgres://') || rawDatabaseUrl.startsWith('postgresql://')));
exports.isDbAvailable = false;
const setDbAvailable = (available) => {
    exports.isDbAvailable = available;
};
exports.setDbAvailable = setDbAvailable;
const createSequelizeInstance = () => {
    // Use PostgreSQL when explicitly enabled or when a real Postgres DATABASE_URL is configured on serverless
    if ((process.env.USE_POSTGRES === 'true' && env_1.env.DATABASE_URL.startsWith('postgres')) ||
        (exports.isServerlessRuntime && exports.hasConfiguredPostgres)) {
        const connectionUrl = exports.hasConfiguredPostgres ? rawDatabaseUrl : env_1.env.DATABASE_URL;
        logger_1.logger.info('Initializing PostgreSQL Sequelize instance...');
        return new sequelize_1.Sequelize(connectionUrl, {
            logging: false,
            dialect: 'postgres',
            dialectModule: pg_1.default,
            pool: {
                max: exports.isServerlessRuntime ? 2 : 5,
                min: 0,
                acquire: 3000,
                idle: 10000,
            },
        });
    }
    // On serverless without DATABASE_URL, bind pure-JS pg dialect so Model.init succeeds without native sqlite3,
    // while keeping isDbAvailable = false so requests execute via stateless/in-memory fallback without connecting.
    if (exports.isServerlessRuntime) {
        logger_1.logger.info('Serverless runtime without DATABASE_URL detected; stateless fallback mode active.');
        return new sequelize_1.Sequelize('postgres://localhost:5432/clarifyx_dev', {
            dialect: 'postgres',
            dialectModule: pg_1.default,
            logging: false,
            pool: { max: 1, min: 0, acquire: 1000, idle: 1000 },
        });
    }
    // SQLite storage for standard local Node.js environments and tests
    const storagePath = path_1.default.join(process.cwd(), 'clarifyx_dev.sqlite');
    logger_1.logger.info(`Using SQLite storage at: ${storagePath}`);
    return new sequelize_1.Sequelize({
        dialect: 'sqlite',
        storage: storagePath,
        logging: false,
    });
};
exports.createSequelizeInstance = createSequelizeInstance;
exports.sequelize = (0, exports.createSequelizeInstance)();
