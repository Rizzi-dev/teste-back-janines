// src/services/order/order.service.js
import db from '../../config/database.js';
import { getOpenCartId } from '../cart/cart.service.js';

/** Status padronizados do pedido */
export const ORDER_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  CANCELED: 'canceled'
};

/** Util: parse JSON com segurança */
function safeParse(json) {
  if (!json) return null;
  if (typeof json === 'object') return json;
  try { return JSON.parse(json); } catch { return null; }
}

/**
 * Enriquecer opcoes_json de um item (somente quando item_type = 'kit')
 * - Se houver carrinho_itens.detalhes, ela vira "descricao" do bolo
 * - Se bolo for string => { sabor: <string>, descricao: <detalhe> }
 * - Se bolo for objeto e sem descricao => adiciona descricao
 */
function enrichKitOptionsWithDetails(opcoes_json, item_type, cartItemDetalhes) {
  const type = String(item_type || '').toLowerCase();
  if (type !== 'kit') {
    return typeof opcoes_json === 'string'
      ? opcoes_json
      : (opcoes_json ? JSON.stringify(opcoes_json) : null);
  }

  const opts = safeParse(opcoes_json) || {};
  const details = (cartItemDetalhes || '').trim();

  if (!opts.bolo) {
    return JSON.stringify(opts);
  }

  if (typeof opts.bolo === 'string') {
    const novo = { sabor: opts.bolo };
    if (details) novo.descricao = details;
    opts.bolo = novo;
  } else if (typeof opts.bolo === 'object' && !opts.bolo.descricao && details) {
    opts.bolo.descricao = details;
  }

  return JSON.stringify(opts);
}

/** Carrega itens do carrinho com preço do produto */
async function loadCartItemsWithPrice(cartId) {
  const [rows] = await db.query(
    `SELECT 
        i.id            AS cart_item_id,
        i.item_type,
        i.item_id,
        i.quantidade,
        i.opcoes_json,
        i.detalhes      AS cart_item_detalhes,
        p.descricao     AS produto_descricao,
        p.preco,
        p.imagem_url,
        p.tipo          AS produto_tipo
     FROM carrinho_itens i
     JOIN produtos p ON p.id = i.item_id
    WHERE i.carrinho_id = ?`,
    [cartId]
  );
  return rows || [];
}

/**
 * Cria pedido a partir do carrinho aberto do usuário.
 * - Por padrão cria com status "pending".
 * - Se enviar objeto "mp" (Mercado Pago), salva preference_id/payment/status.
 *
 * @param {Object} params
 * @param {number} params.userId
 * @param {Object} params.customer  { nome, sobrenome, email, telefone, entrega(0|1), endereco, cep, cidade, estado, pais, data_entrega, horario_entrega, frete }
 * @param {Object} [params.mp]      { preference_id, payment_id, status }
 * @returns Pedido completo (com itens)
 */
export async function createOrderFromCart({
  userId,
  customer,
  mp = {}
}) {
  if (!userId) throw new Error('userId obrigatório');

  const cartId = await getOpenCartId(userId);
  if (!cartId) {
    const e = new Error('Carrinho vazio ou inexistente');
    e.status = 400;
    throw e;
  }

  const items = await loadCartItemsWithPrice(cartId);
  if (!items.length) {
    const e = new Error('Seu carrinho não tem itens');
    e.status = 400;
    throw e;
  }

  const totalItens = items.reduce((acc, it) => acc + Number(it.preco) * Number(it.quantidade), 0);

  // FRETE: soma ao total quando entrega = true
  const entregaFlag = customer?.entrega ? 1 : 0;
  const freteVal    = entregaFlag ? Number(customer?.frete || 0) : 0;
  const totalFinal  = Number(totalItens) + Number(freteVal);

  // Dados do MP (opcionais)
  const preferenceId = mp.preference_id || null;
  const paymentId    = mp.payment_id || null;

  const initialStatus = [ORDER_STATUS.PAID, ORDER_STATUS.PENDING, ORDER_STATUS.FAILED, ORDER_STATUS.CANCELED]
    .includes(String(mp.status || '').toLowerCase())
    ? String(mp.status).toLowerCase()
    : ORDER_STATUS.PENDING;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // cria pedido (status default = pending)
    let pedidoId;

    try {
      // TENTATIVA COM COLUNA FRETE
      const [resPedido] = await conn.execute(
        `INSERT INTO pedidos 
          (user_id, nome, sobrenome, email, telefone, entrega, endereco, cep, cidade, estado, pais,
           total, frete, status, notificado, mercadopago_id, preference_id, data_entrega, horario_entrega,
           created_at, updated_at)
         VALUES
          (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NOW(), NOW())`,
        [
          userId,
          customer?.nome || null,
          customer?.sobrenome || null,
          customer?.email || null,
          customer?.telefone || null,
          entregaFlag,
          customer?.endereco || null,
          customer?.cep || null,
          customer?.cidade || null,
          customer?.estado || null,
          customer?.pais || null,
          Number(totalFinal).toFixed(2),
          Number(freteVal).toFixed(2),
          initialStatus,
          paymentId,
          preferenceId,
          customer?.data_entrega || null,
          customer?.horario_entrega || null,
        ]
      );
      pedidoId = resPedido.insertId;
    } catch (errWithFreteColumn) {
      // FALLBACK SEM COLUNA FRETE
      const [resPedido] = await conn.execute(
        `INSERT INTO pedidos 
          (user_id, nome, sobrenome, email, telefone, entrega, endereco, cep, cidade, estado, pais,
           total, status, notificado, mercadopago_id, preference_id, data_entrega, horario_entrega,
           created_at, updated_at)
         VALUES
          (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NOW(), NOW())`,
        [
          userId,
          customer?.nome || null,
          customer?.sobrenome || null,
          customer?.email || null,
          customer?.telefone || null,
          entregaFlag,
          customer?.endereco || null,
          customer?.cep || null,
          customer?.cidade || null,
          customer?.estado || null,
          customer?.pais || null,
          Number(totalFinal).toFixed(2),
          initialStatus,
          paymentId,
          preferenceId,
          customer?.data_entrega || null,
          customer?.horario_entrega || null,
        ]
      );
      pedidoId = resPedido.insertId;
    }

    // itens do pedido — TABELA: pedido_itens (enriquece opcoes_json nos KITS)
    for (const it of items) {
      const subtotal = Number(it.preco) * Number(it.quantidade);

      const enrichedOpcoes = enrichKitOptionsWithDetails(
        it.opcoes_json,
        it.item_type,
        it.cart_item_detalhes
      );

      await conn.execute(
        `INSERT INTO pedido_itens
          (pedido_id, item_type, item_id, quantidade, subtotal, opcoes_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          pedidoId,
          it.item_type, // 'produto' | 'kit'
          it.item_id,
          it.quantidade,
          Number(subtotal).toFixed(2),
          enrichedOpcoes,
        ]
      );
    }

    // finaliza carrinho
    await conn.execute(
      `UPDATE carrinhos SET finalizado = 1, updated_at = NOW() WHERE id = ?`,
      [cartId]
    );

    await conn.commit();

    const pedidoCompleto = await getOrderByIdForUser({ userId, orderId: pedidoId });
    return pedidoCompleto;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * Monta um resumo em texto dos itens do pedido
 * Usa opcoes_json dos KITS (bolo/salgados/doces) e descrição dos produtos simples.
 */
function buildItemsSummary(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return '';

  const kits = [];
  const outros = [];

  for (const r of rows) {
    const type = String(r.item_type || '').toLowerCase();

    if (type === 'kit') {
      const json = safeParse(r.opcoes_json) || {};
      const parts = [];

      if (json.bolo) {
        if (typeof json.bolo === 'string') {
          parts.push(`Bolo ${json.bolo.toUpperCase()}`);
        } else {
          const sabor = (json.bolo.sabor || '').toUpperCase();
          const desc  = (json.bolo.descricao || '').trim();
          parts.push(`Bolo ${sabor}${desc ? ` - ${desc}` : ''}`);
        }
      }

      if (Array.isArray(json.salgados) && json.salgados.length) {
        const s = json.salgados.map(x =>
          `${String(x.sabor || '').toLowerCase()} (${Number(x.quantidade || 0)})`
        ).join(', ');
        if (s) parts.push(`Salgados: ${s}`);
      }

      if (Array.isArray(json.doces) && json.doces.length) {
        const d = json.doces.map(x =>
          `${String(x.sabor || '').toLowerCase()} (${Number(x.quantidade || 0)})`
        ).join(', ');
        if (d) parts.push(`Doces: ${d}`);
      }

      const kitLine = parts.length
        ? `Kit: ${parts.join('; ')}`
        : `Kit: ${(r.produto_descricao || 'ITEM').toUpperCase()} (${r.quantidade})`;

      kits.push(kitLine);
    } else {
      const nome = r.produto_descricao || 'Item';
      outros.push(`${nome.toUpperCase()} (${r.quantidade})`);
    }
  }

  let line = '';
  if (kits.length) line += kits.join(' | ');
  if (outros.length) {
    if (line) line += ' | ';
    line += outros.join(', ');
  }

  if (!line) line = '';
  if (line.length > 1000) line = line.slice(0, 997) + '...';

  return line;
}

/** Lista pedidos do usuário (resumo + itens + resumo_itens) */
export async function listOrdersByUser({ userId, page = 1, limit = 20 }) {
  const pageInt  = Math.max(1, Number(page || 1));
  const limitInt = Math.max(1, Number(limit || 20));
  const offsetInt = (pageInt - 1) * limitInt;

  // Total de pedidos do usuário
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM pedidos WHERE user_id = ?`,
    [userId]
  );
  const total = Number(countRows?.[0]?.total || 0);

  if (total === 0) {
    return {
      page: pageInt,
      limit: limitInt,
      total: 0,
      items: []
    };
  }

  // Pedidos da página atual
  const [orders] = await db.query(
    `SELECT id, total, status, created_at, data_entrega, horario_entrega
       FROM pedidos
      WHERE user_id = ?
   ORDER BY id DESC
      LIMIT ${limitInt} OFFSET ${offsetInt}`,
    [userId]
  );

  if (!orders.length) {
    return {
      page: pageInt,
      limit: limitInt,
      total,
      items: []
    };
  }

  const items = [];

  // Para cada pedido, busca os itens em uma query separada (sem IN, sem array de params complexo)
  for (const order of orders) {
    const [itensRows] = await db.query(
      `SELECT 
          pi.id,
          pi.item_type,
          pi.item_id,
          pi.quantidade,
          pi.subtotal,
          pi.opcoes_json,
          p.descricao AS produto_descricao,
          p.preco,
          p.imagem_url,
          p.tipo      AS produto_tipo
       FROM pedido_itens pi
       LEFT JOIN produtos p ON p.id = pi.item_id
      WHERE pi.pedido_id = ?
      ORDER BY pi.id ASC`,
      [order.id]
    );

    const itens = itensRows.map(r => {
      const itemObj = r.produto_descricao ? {
        descricao: r.produto_descricao,
        preco: Number(r.preco),
        imagem_url: r.imagem_url,
        tipo: r.produto_tipo
      } : null;

      return {
        id: r.id,
        item_type: r.item_type,
        item_id: r.item_id,
        quantidade: r.quantidade,
        subtotal: Number(r.subtotal),
        opcoes_json: r.opcoes_json || null,
        item: itemObj,
        produto: itemObj
      };
    });

    const resumo_itens = buildItemsSummary(itensRows);

    items.push({
      id: order.id,
      total: Number(order.total),
      status: order.status,
      created_at: order.created_at,
      data_entrega: order.data_entrega,
      horario_entrega: order.horario_entrega,
      itens,
      resumo_itens
    });
  }

  return {
    page: pageInt,
    limit: limitInt,
    total,
    items
  };
}

/** Detalhe do pedido (com itens) */
export async function getOrderByIdForUser({ userId, orderId }) {
  const [pedidoRows] = await db.query(
    `SELECT id, user_id, nome, sobrenome, email, telefone, entrega, endereco,
            cep, cidade, estado, pais, total, status, notificado,
            mercadopago_id, preference_id, data_entrega, horario_entrega,
            created_at, updated_at
       FROM pedidos
      WHERE id = ? AND user_id = ?
      LIMIT 1`,
    [orderId, userId]
  );

  const pedido = pedidoRows?.[0];
  if (!pedido) {
    const e = new Error('Pedido não encontrado');
    e.status = 404;
    throw e;
  }

  const [itens] = await db.query(
    `SELECT 
        pi.id,
        pi.item_type,
        pi.item_id,
        pi.quantidade,
        pi.subtotal,
        pi.opcoes_json,
        p.descricao     AS descricao,
        p.preco,
        p.imagem_url,
        p.tipo          AS produto_tipo
     FROM pedido_itens pi
     LEFT JOIN produtos p ON p.id = pi.item_id
    WHERE pi.pedido_id = ?
    ORDER BY pi.id ASC`,
    [orderId]
  );

  return {
    id: pedido.id,
    user_id: pedido.user_id,
    cliente: {
      nome: pedido.nome,
      sobrenome: pedido.sobrenome,
      email: pedido.email,
      telefone: pedido.telefone,
    },
    entrega: {
      entrega: Boolean(pedido.entrega),
      endereco: pedido.endereco,
      cep: pedido.cep,
      cidade: pedido.cidade,
      estado: pedido.estado,
      pais: pedido.pais,
      data_entrega: pedido.data_entrega,
      horario_entrega: pedido.horario_entrega
    },
    pagamento: {
      status: pedido.status,              // pending|paid|...
      notificado: Boolean(pedido.notificado),
      mercadopago_id: pedido.mercadopago_id,
      preference_id: pedido.preference_id
    },
    total: Number(pedido.total),
    created_at: pedido.created_at,
    updated_at: pedido.updated_at,
    itens: itens.map(r => {
      const itemObj = r.descricao ? {
        descricao: r.descricao,
        preco: Number(r.preco),
        imagem_url: r.imagem_url,
        tipo: r.produto_tipo
      } : null;

      return {
        id: r.id,
        item_type: r.item_type,
        item_id: r.item_id,
        quantidade: r.quantidade,
        subtotal: Number(r.subtotal),
        opcoes_json: r.opcoes_json || null,
        item: itemObj,
        produto: itemObj
      };
    })
  };
}
