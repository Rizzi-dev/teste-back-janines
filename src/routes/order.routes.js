import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { checkout, listMyOrders, getMyOrder } from '../controllers/order/order.controller.js';
import { checkoutValidators } from '../controllers/order/order.validators.js';
import { validationResult } from 'express-validator';

const router = Router();

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });
  next();
};

// a ordem importa:
router.post('/checkout', authMiddleware, checkoutValidators, handleValidation, checkout);
router.get('/my', authMiddleware, listMyOrders);
router.get('/:id', authMiddleware, getMyOrder); // <- sem parênteses/regex

export default router;
