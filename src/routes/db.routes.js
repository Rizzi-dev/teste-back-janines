import { Router } from 'express';
import db from '../config/database.js';

const router = Router();

router.get('/ping', async (req, res) => {
  try {
    const ok = await db.test();
    return res.json({ database: ok ? 'ok' : 'failed' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB ping failed', details: err.message });
  }
});

export default router;
