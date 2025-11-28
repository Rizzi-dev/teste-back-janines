// routes/dev.js
import { Router } from 'express';
import db from '../config/database.js';
import { notifyOrderPaidInternal } from '../services/notify/whatsapp.service.js';

const router = Router();

/**
 * POST /api/dev/notify-order/:id
 * Dispara o template com TODAS as informações do pedido,
 * incluindo Endereço quando entrega=1 e tratando kits (opcoes_json).
 */
router.post('/notify-order/:id', async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isFinite(orderId) || orderId <= 0) {
      return res.status(422).json({ error: 'orderId inválido' });
    }

    // Pedido com endereco incluso
    const [rows] = await db.query(
      `SELECT id, total, nome, sobrenome, telefone, email, entrega, horario_entrega, endereco
         FROM pedidos
        WHERE id = ?
        LIMIT 1`,
      [orderId]
    );
    const pedido = rows?.[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido não encontrado' });

    // Itens, incluindo item_type e opcoes_json (para kit)
    const [itens] = await db.query(
      `SELECT 
          pi.quantidade,
          pi.item_type,
          pi.opcoes_json,
          p.descricao,
          p.tipo AS produto_tipo
         FROM pedido_itens pi
         LEFT JOIN produtos p ON p.id = pi.item_id
        WHERE pi.pedido_id = ?
        ORDER BY pi.id ASC`,
      [orderId]
    );

    const wa = await notifyOrderPaidInternal({ pedido, itens });
    return res.json({ ok: true, wa });
  } catch (err) {
    console.error('DEV notify-order error:', err?.response?.data || err);
    return res.status(500).json({ error: 'Falha ao notificar', waErr: err?.response?.data || null });
  }
});

export default router;
