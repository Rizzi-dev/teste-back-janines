// src/controllers/order/order.controller.js
import { validationResult } from 'express-validator';
import {
  createOrderFromCart,
  listOrdersByUser,
  getOrderByIdForUser
} from '../../services/order/order.service.js';

/**
 * POST /api/orders/checkout
 */
export async function checkout(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const userId = req.user.id;

    const {
      nome,
      sobrenome,
      email,
      telefone,
      entrega,          // boolean/0|1
      endereco,
      cep,
      cidade,
      estado,
      pais,
      data_entrega,     // "YYYY-MM-DD"
      horario_entrega,  // "HH:MM"
      frete,            // <<==== NOVO: frete vindo do front (Number)
      preference_id,
      mercadopago_id
    } = req.body;

    const pedido = await createOrderFromCart({
      userId,
      customer: {
        nome,
        sobrenome,
        email,
        telefone,
        entrega,
        endereco,
        cep,
        cidade,
        estado,
        pais,
        data_entrega,
        horario_entrega,
        frete: Number(frete || 0), // <<==== passa frete pro service
      },
      mp: {
        preference_id: preference_id || null,
        mercadopago_id: mercadopago_id || null
      }
    });

    return res.status(201).json({
      message: 'Pedido criado com sucesso.',
      pedido
    });
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao criar pedido' });
  }
}

/**
 * GET /api/orders/my
 * Retorna ARRAY simples (o front espera array)
 */
export async function listMyOrders(req, res) {
  try {
    const userId = req.user.id;
    const { page, limit } = req.query;
    const result = await listOrdersByUser({
      userId,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20
    });

    res.setHeader('X-Total-Count', String(result.total));
    res.setHeader('X-Page', String(result.page));
    res.setHeader('X-Limit', String(result.limit));

    return res.json(result.items);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao listar pedidos' });
  }
}

/**
 * GET /api/orders/:id
 */
export async function getMyOrder(req, res) {
  try {
    const userId = req.user.id;
    const orderId = Number(req.params.id);
    if (!orderId || orderId < 1) return res.status(422).json({ error: 'id inválido' });

    const order = await getOrderByIdForUser({ userId, orderId });
    return res.json(order);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao buscar pedido' });
  }
}
