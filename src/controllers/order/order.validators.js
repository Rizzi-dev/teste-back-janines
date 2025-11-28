import { body } from 'express-validator';

export const checkoutValidators = [
  body('tipo_entrega')
    .optional()
    .isIn(['retirada', 'entrega'])
    .withMessage("tipo_entrega deve ser 'retirada' ou 'entrega'"),

  body('entrega').optional().isBoolean().toBoolean(),

  body('data_entrega')
    .optional()
    .isISO8601()
    .withMessage('data_entrega inválida (ISO 8601)'),

  body('horario_entrega')
    .optional()
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('horario_entrega inválido (HH:mm)'),

  body('cep')
    .if((value, { req }) => req.body.entrega === true)
    .notEmpty().withMessage('cep é obrigatório para entrega')
    .bail()
    .isLength({ min: 8, max: 9 }).withMessage('cep deve ter 8-9 caracteres'),

  body('endereco')
    .if((value, { req }) => req.body.entrega === true)
    .notEmpty().withMessage('endereco é obrigatório para entrega'),

  body('cidade')
    .if((value, { req }) => req.body.entrega === true)
    .notEmpty().withMessage('cidade é obrigatório para entrega'),

  body('estado')
    .if((value, { req }) => req.body.entrega === true)
    .notEmpty().withMessage('estado é obrigatório para entrega'),

  body('frete').optional().isNumeric().toFloat(),
  body('nome').optional().trim(),
  body('sobrenome').optional().trim(),
  body('email').optional().isEmail().withMessage('email inválido'),
  body('telefone').optional().trim(),
];
