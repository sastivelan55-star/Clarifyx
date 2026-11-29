"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const database_1 = require("../config/database");
const logger_1 = require("../config/logger");
const router = (0, express_1.Router)();
router.get('/', async (req, res) => {
    let dbStatus = database_1.isDbAvailable ? 'connected' : 'stateless_fallback';
    if (!(database_1.isServerlessRuntime && !database_1.hasConfiguredPostgres)) {
        try {
            await database_1.sequelize.authenticate();
            (0, database_1.setDbAvailable)(true);
            dbStatus = 'connected';
        }
        catch (error) {
            (0, database_1.setDbAvailable)(false);
            dbStatus = 'disconnected';
            logger_1.logger.warn('Health check DB ping warning:', error.message);
        }
    }
    // Always return 200 for server liveness, detailing individual service states
    res.status(200).json({
        success: true,
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
            api: 'operational',
            database: dbStatus,
            scanners: {
                url: 'HEURISTIC',
                message: 'HEURISTIC',
                image: 'FORENSIC_QR',
                video: 'FORENSIC_VIDEO',
                voice: 'FORENSIC_AUDIO',
                fake_news: 'LIVE_WEB_FACT_CHECK',
                fakeNews: 'LIVE_WEB_FACT_CHECK',
            }
        }
    });
});
exports.default = router;
