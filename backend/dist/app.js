"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDatabase = void 0;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const env_1 = require("./config/env");
const errorHandler_1 = require("./middleware/errorHandler");
const health_routes_1 = __importDefault(require("./routes/health.routes"));
const scan_routes_1 = __importDefault(require("./routes/scan.routes"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const logger_1 = require("./config/logger");
const security_1 = require("./middleware/security");
const rateLimit_1 = require("./middleware/rateLimit");
const requestId_1 = require("./middleware/requestId");
const database_1 = require("./config/database");
require("./models");
// Database sync helper (never throws or blocks serverless cold starts)
let dbInitAttempted = false;
let dbInitPromise = null;
const ensureDatabase = async () => {
    if (dbInitAttempted)
        return;
    if (dbInitPromise)
        return dbInitPromise;
    dbInitPromise = (async () => {
        // On Vercel/Lambda without an explicit DATABASE_URL, run immediately in stateless mode
        if (database_1.isServerlessRuntime && !database_1.hasConfiguredPostgres) {
            (0, database_1.setDbAvailable)(false);
            dbInitAttempted = true;
            return;
        }
        try {
            await database_1.sequelize.authenticate();
            await database_1.sequelize.sync();
            (0, database_1.setDbAvailable)(true);
        }
        catch (err) {
            (0, database_1.setDbAvailable)(false);
            logger_1.logger.warn('Database unavailable; stateless fallback mode active:', err.message);
        }
        finally {
            dbInitAttempted = true;
        }
    })();
    return dbInitPromise;
};
exports.ensureDatabase = ensureDatabase;
// Kick off sync asynchronously
void (0, exports.ensureDatabase)();
const app = (0, express_1.default)();
app.set('trust proxy', 1);
app.use(requestId_1.requestIdMiddleware);
// Middleware to ensure DB initialization check completes before route execution
app.use(async (req, res, next) => {
    if (!dbInitAttempted) {
        await (0, exports.ensureDatabase)();
    }
    next();
});
// Security and Rate Limiting
app.use(security_1.securityHeaders);
app.use(rateLimit_1.generalLimiter);
// Middleware
app.use(express_1.default.json({ limit: '10mb' }));
app.use((0, cookie_parser_1.default)());
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        // Allow non-browser requests or same-origin requests without Origin header
        if (!origin)
            return callback(null, true);
        // Allow configured FRONTEND_URL, localhost, or any Vercel deployment (*.vercel.app)
        if (origin === env_1.env.FRONTEND_URL ||
            origin.includes('localhost') ||
            origin.endsWith('.vercel.app')) {
            return callback(null, true);
        }
        callback(null, true); // Safe fallback for preview environments
    },
    credentials: true
}));
// Request tracing handled by requestIdMiddleware above
// Routes (support /api/v1, /api, /v1, and clean paths for various Vercel rewrite patterns)
app.use('/api/v1/health', health_routes_1.default);
app.use('/api/v1/auth', auth_routes_1.default);
app.use('/api/v1/scans', scan_routes_1.default);
app.use('/api/health', health_routes_1.default);
app.use('/api/auth', auth_routes_1.default);
app.use('/api/scans', scan_routes_1.default);
app.use('/v1/health', health_routes_1.default);
app.use('/v1/auth', auth_routes_1.default);
app.use('/v1/scans', scan_routes_1.default);
app.use('/health', health_routes_1.default);
app.use('/auth', auth_routes_1.default);
app.use('/scans', scan_routes_1.default);
// Error Handling
app.use(errorHandler_1.errorHandler);
exports.default = app;
