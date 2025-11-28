// src/routes/auth.routes.js
import { Router } from 'express';
import { body } from 'express-validator';
import { register, login, me } from '../controllers/user/auth.controller.js';
import { getProfile, updateProfile } from '../controllers/user/profile.controller.js';
import {
  listAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
} from '../controllers/user/address.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

// Registro (com confirmação de senha)
router.post(
  '/register',
  [
    body('name').isString().trim().isLength({ min: 2 }),
    body('email').isEmail().normalizeEmail(),
    body('password').isString().isLength({ min: 6 }),
    body('password_confirmation')
      .custom((value, { req }) => {
        if (typeof value !== 'string') throw new Error('password_confirmation é obrigatório');
        if (value !== req.body.password) throw new Error('As senhas não coincidem');
        return true;
      })
  ],
  register
);

// Login
router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isString().isLength({ min: 6 })
  ],
  login
);

// Quem sou eu (token)
router.get('/me', authMiddleware, me);

// Perfil completo (GET)
router.get('/profile', authMiddleware, getProfile);

// Atualizar perfil (PATCH)
router.patch(
  '/profile',
  authMiddleware,
  [
    body('name').optional().isString().trim().isLength({ min: 2 }),
    body('email').optional().isEmail().normalizeEmail(),
    body('telefone').optional().isString().trim().isLength({ min: 8, max: 20 }),
    body('cpf')
      .optional()
      .isString()
      .matches(/^\d{11}$/)
      .withMessage('CPF deve ter 11 dígitos numéricos'),
    body('data_nascimento')
      .optional()
      .isISO8601()
      .withMessage('data_nascimento deve estar em formato ISO (YYYY-MM-DD)')
  ],
  updateProfile
);

/**
 * ENDEREÇOS
 */

// Listar endereços
router.get('/addresses', authMiddleware, listAddresses);

// Criar endereço
router.post(
  '/addresses',
  authMiddleware,
  [
    body('rua').isString().trim().notEmpty(),
    body('bairro').isString().trim().notEmpty(),
    body('numero').isString().trim().notEmpty(),
    body('cep').isString().trim().isLength({ min: 8, max: 9 }),
    body('complemento').optional().isString().trim(),
    body('is_main').optional().isBoolean().toBoolean(),
  ],
  addAddress
);

// Atualizar endereço
router.patch(
  '/addresses/:id',
  authMiddleware,
  [
    body('rua').optional().isString().trim().notEmpty(),
    body('bairro').optional().isString().trim().notEmpty(),
    body('numero').optional().isString().trim().notEmpty(),
    body('cep').optional().isString().trim().isLength({ min: 8, max: 9 }),
    body('complemento').optional().isString().trim(),
    body('is_main').optional().isBoolean().toBoolean(),
  ],
  updateAddress
);

// Remover endereço
router.delete('/addresses/:id', authMiddleware, deleteAddress);

export default router;
