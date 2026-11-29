import { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  const requestId = req.requestId || (typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'] : undefined);

  logger.error(err.message || 'Internal Server Error', {
    stack: err.stack,
    requestId,
    path: req.originalUrl || req.url,
  });

  const statusCode = err.statusCode || 500;
  
  if (err.name === 'ZodError') {
    return res.status(400).json({
      success: false,
      requestId,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        requestId,
        details: err.errors
      }
    });
  }

  res.status(statusCode).json({
    success: false,
    requestId,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: statusCode === 500 ? 'An unexpected error occurred' : err.message,
      requestId
    }
  });
};
