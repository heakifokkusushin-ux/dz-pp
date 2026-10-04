import type { Request, Response, NextFunction } from 'express';
import { requireAuth } from './auth.js';

export async function requireGuildMember(req: Request, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    if (req.user?.country_code.trim().toUpperCase() !== 'DZ') {
      res.status(403).json({ error: 'Guild participation is limited to Algerian osu! accounts.' });
      return;
    }
    next();
  });
}
