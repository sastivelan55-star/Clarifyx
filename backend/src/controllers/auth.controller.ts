import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models';
import { isDbAvailable } from '../config/database';
import { logger } from '../config/logger';

const jwtSecret = process.env.SESSION_SECRET || 'dev_secret_key';
const GUEST_USER_ID = '00000000-0000-0000-0000-000000000001';

const registerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8)
  })
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string()
  })
});

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isDbAvailable) {
      return res.status(503).json({
        success: false,
        error: { code: 'DATABASE_UNAVAILABLE', message: 'Account registration requires an active database. Guest SOC scanning remains available.' }
      });
    }

    const { email, password } = req.body;

    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ success: false, error: { code: 'CONFLICT', message: 'Email already exists' } });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ email, password: hashedPassword });

    const token = jwt.sign({ id: user.id, email: user.email }, jwtSecret, { expiresIn: '7d' });

    res.cookie('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.status(201).json({
      success: true,
      data: { id: user.id, email: user.email, createdAt: user.createdAt }
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!isDbAvailable) {
      return res.status(503).json({
        success: false,
        error: { code: 'DATABASE_UNAVAILABLE', message: 'Account login requires an active database. Guest SOC scanning remains available.' }
      });
    }

    const { email, password } = req.body;

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } });
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, jwtSecret, { expiresIn: '7d' });

    res.cookie('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.status(200).json({
      success: true,
      data: { id: user.id, email: user.email, createdAt: user.createdAt }
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.clearCookie('auth_token');
    res.status(200).json({ success: true, data: { message: 'Logged out successfully' } });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const currentUser = req.user || { id: GUEST_USER_ID, email: 'analyst@clarifyx.soc' };

    if (!isDbAvailable || currentUser.id === GUEST_USER_ID) {
      return res.status(200).json({
        success: true,
        data: {
          id: currentUser.id,
          email: currentUser.email,
          createdAt: new Date().toISOString(),
        }
      });
    }

    try {
      const user = await User.findByPk(currentUser.id, { attributes: ['id', 'email', 'createdAt'] });
      if (!user) {
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
      }
      return res.status(200).json({ success: true, data: user });
    } catch (dbErr: any) {
      logger.warn('Auth /me DB lookup skipped (stateless fallback active):', dbErr.message);
      return res.status(200).json({
        success: true,
        data: {
          id: currentUser.id,
          email: currentUser.email,
          createdAt: new Date().toISOString(),
        }
      });
    }
  } catch (error) {
    next(error);
  }
};

export { registerSchema, loginSchema };
