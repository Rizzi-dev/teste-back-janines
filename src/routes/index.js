import { Router } from 'express';
import authRoutes from './auth.routes.js';
import cartRoutes from './cart.routes.js';
import productRoutes from './product.routes.js';
import orderRoutes from './order.routes.js';
import paymentsRoutes from './payments.routes.js'
import devRoutes from './dev.js';
import shippingRoutes from './shipping.routes.js';

const router = Router();

router.get('/health', (req, res) => res.json({ status: 'ok' }));

// Públicas
router.use('/products', productRoutes);

// Autenticadas
router.use('/auth', authRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/', paymentsRoutes);
router.use('/dev', devRoutes);
router.use('/shipping', shippingRoutes);

export default router;
