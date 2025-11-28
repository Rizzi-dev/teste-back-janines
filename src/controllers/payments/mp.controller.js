// src/controllers/payments/mp.controller.js
import { MercadoPagoConfig, Preference, Payment, MerchantOrder } from 'mercadopago';
import db from '../../config/database.js';
import { 
  notifyOrderPaidCustomer,
  notifyOrderPaidInternal, // 👈 envio interno para o restaurante (pedido_interno_texto)
} from '../../services/notify/whatsapp.service.js';

const mp = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });

// POST /api/mercadopago/checkout
export async function createCheckoutPreference(req, res) {
  try {
    const { orderId, items } = req.body;
    if (!orderId) return res.status(422).json({ error: 'orderId é obrigatório' });

    const [rows] = await db.query(
      'SELECT id, total FROM pedidos WHERE id = ? LIMIT 1',
      [orderId]
    );
    const order = rows?.[0];
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });

    const pref = new Preference(mp);
    const body = {
      items: items?.length ? items : [{
        title: `Pedido #${orderId}`,
        quantity: 1,
        unit_price: Number(order.total || 0),
        currency_id: 'BRL'
      }],
      back_urls: {
        success: `https://buffetjanines.com.br/mp/success`,
        failure: `https://buffetjanines.com.br/mp/failure`,
        pending: `https://buffetjanines.com.br/mp/pending`
      },
      auto_return: 'approved',
      notification_url: process.env.MP_WEBHOOK_URL,
      external_reference: String(orderId)
    };

    const result = await pref.create({ body });
    const preferenceId = result?.id || result?.body?.id;
    const init_point   = result?.init_point || result?.body?.init_point;

    if (preferenceId) {
      await db.query(
        'UPDATE pedidos SET preference_id = ?, updated_at = NOW() WHERE id = ?',
        [String(preferenceId), Number(orderId)]
      );
    }

    return res.json({ preferenceId, init_point });
  } catch (e) {
    console.error('MP create preference error:', e?.response?.data || e);
    return res.status(500).json({ error: 'Erro ao criar preferência' });
  }
}

// POST /api/mercadopago/webhook
export async function webhookHandler(req, res) {
  try {
    const { query, body } = req;

    // MP pode enviar em query (?type=payment&data.id=...) ou em body
    let paymentId = query['data.id'] || body?.data?.id || query?.id;
    if (!paymentId) return res.status(200).send('ok');

    const pay = new Payment(mp);
    const payment = await pay.get({ id: String(paymentId) });
    const mpStatus = payment?.status; // approved | pending | rejected | in_process ...

    // Tentar obter o orderId (external_reference)
    let externalRef = payment?.external_reference;
    if (!externalRef && payment?.order?.id) {
      const mo = new MerchantOrder(mp);
      const merchantOrder = await mo.get({ merchantOrderId: payment.order.id });
      externalRef = merchantOrder?.external_reference;
    }
    if (!externalRef) return res.status(200).send('ok');

    const orderId = Number(externalRef);

    // Mapeamento para os seus valores da coluna "status" (pt-BR)
    let statusToSet = 'pendente';
    if (mpStatus === 'approved') statusToSet = 'pago';
    else if (mpStatus === 'in_process' || mpStatus === 'pending') statusToSet = 'pendente';
    // else if (mpStatus === 'rejected') statusToSet = 'rejeitado';

    // 1) Atualiza o pedido com o status do MP
    await db.query(
      `UPDATE pedidos
         SET status = ?, mercadopago_id = ?, updated_at = NOW()
       WHERE id = ?`,
      [statusToSet, String(paymentId), orderId]
    );

    // 2) Se ficou "pago", notifica via WhatsApp (cliente + restaurante) uma vez só
    if (statusToSet === 'pago') {
      // Busca o pedido
      const [pRows] = await db.query(
        `SELECT id, total, notificado,
                nome, sobrenome, telefone, email,
                entrega, horario_entrega, endereco,
                data_entrega
           FROM pedidos
          WHERE id = ?
          LIMIT 1`,
        [orderId]
      );
      const pedido = pRows?.[0];

      if (pedido) {
        try {
          // 🔒 TRAVA ANTI-DUPLICADO:
          // só a primeira requisição que pegar notificado=0 vira 1 e envia WhatsApp
          const [updateRes] = await db.query(
            'UPDATE pedidos SET notificado = 1, updated_at = NOW() WHERE id = ? AND notificado = 0',
            [orderId]
          );

          if (updateRes.affectedRows > 0) {
            // ✅ 1) Cliente (template "model")
            await notifyOrderPaidCustomer({ pedido });

            // ✅ 2) Restaurante / monitores (template interno "pedido_interno_texto" via WA_TEMPLATE)
            // Itens completos, com item_type + opcoes_json para montar kits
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

            await notifyOrderPaidInternal({ pedido, itens });
          } else {
            // Já foi notificado por outra chamada concorrente do webhook
            console.log('[WA] Pedido já notificado, ignorando webhook duplicado. ID:', orderId);
          }
        } catch (notifyErr) {
          // Não quebrar o webhook por falha de notificação
          console.error('WA notify error:', notifyErr?.response?.data || notifyErr);
        }
      }
    }

    // Sempre 200 para evitar retries agressivos do MP
    return res.status(200).send('ok');
  } catch (e) {
    console.error('MP webhook error:', e?.response?.data || e);
    return res.status(200).send('ok');
  }
}
