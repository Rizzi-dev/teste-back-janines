import { Router } from 'express';
import { body } from 'express-validator';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { addItem, removeItem, getCart, patchItemQuantity } from '../controllers/cart/cart.controller.js';

const router = Router();

// Listar carrinho aberto do usuário logado
router.get('/', authMiddleware, getCart);

// Adicionar item ao carrinho
router.post(
  '/items',
  authMiddleware,
  [
    body('product_id').isInt({ min: 1 }).withMessage('product_id deve ser inteiro > 0'),
    body('sale_mode').isIn(['kit', 'produto']).withMessage('sale_mode deve ser "kit" ou "produto"'),

    // produto avulso: category obrigatória e options proibido
    body('category')
      .if(body('sale_mode').equals('produto'))
      .isIn(['bolo', 'doce', 'salgado'])
      .withMessage('category deve ser "bolo", "doce" ou "salgado"'),
    body('options')
      .if(body('sale_mode').equals('produto'))
      .custom((v) => !v)
      .withMessage('Produtos avulsos não aceitam "options"'),

    // kit: options obrigatório (objeto)
    body('options')
      .if(body('sale_mode').equals('kit'))
      .isObject()
      .withMessage('Para kit, "options" (opcoes_json) é obrigatório'),

    body('quantity').optional().isInt({ min: 1 }).withMessage('quantity deve ser inteiro > 0'),
    body('details').optional().isString().withMessage('details deve ser string'),
  ],
  addItem
);

// PATCH quantidade (+/- ou setar valor)
router.patch(
  '/items/:itemId',
  authMiddleware,
  patchItemQuantity
);

// Remover item (linha) do carrinho do usuário logado
router.delete('/items/:itemId', authMiddleware, removeItem);

export default router;
