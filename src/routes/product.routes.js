import { Router } from 'express';
import { list, getOne } from '../controllers/product/product.controller.js';

const router = Router();

// Públicas (sem token)
router.get('/', list);
router.get('/:id', getOne);

export default router;
