import { Router, Request, Response } from 'express';
import {
  sequelize,
  isDbAvailable,
  isServerlessRuntime,
  hasConfiguredPostgres,
  setDbAvailable,
} from '../config/database';
import { logger } from '../config/logger';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  let dbStatus = isDbAvailable ? 'connected' : 'stateless_fallback';

  if (!(isServerlessRuntime && !hasConfiguredPostgres)) {
    try {
      await sequelize.authenticate();
      setDbAvailable(true);
      dbStatus = 'connected';
    } catch (error: any) {
      setDbAvailable(false);
      dbStatus = 'disconnected';
      logger.warn('Health check DB ping warning:', error.message);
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

export default router;
