import db from '../../config/database.js';

export async function getOrCreateOpenCart(userId) {
  const [rows] = await db.query(
    'SELECT id FROM carrinhos WHERE user_id = ? AND finalizado = 0 LIMIT 1',
    [userId]
  );
  if (rows?.[0]) return rows[0].id;

  const [res] = await db.query(
    `INSERT INTO carrinhos (user_id, finalizado, created_at, updated_at)
     VALUES (?, 0, NOW(), NOW())`,
    [userId]
  );
  return res.insertId;
}

// Apenas retorna o carrinho aberto (não cria)
export async function getOpenCartId(userId) {
  const [rows] = await db.query(
    'SELECT id FROM carrinhos WHERE user_id = ? AND finalizado = 0 LIMIT 1',
    [userId]
  );
  return rows?.[0]?.id || null;
}

async function getProduct(productId) {
  const [rows] = await db.query(
    'SELECT id, descricao, preco, tipo, imagem_url FROM produtos WHERE id = ? LIMIT 1',
    [productId]
  );
  return rows?.[0] || null;
}

/**
 * Adiciona item ao carrinho
 * - saleMode: "kit" | "produto"
 * - category: "bolo" | "doce" | "salgado" (obrigatório quando saleMode="produto")
 * - options: objeto para kits (salvo em opcoes_json). Para produto deve ser null/undefined
 */
export async function addItemToCart({
  userId,
  productId,
  saleMode,   // "kit" | "produto"
  category,   // quando saleMode="produto": "bolo" | "doce" | "salgado"
  quantity = 1,
  options = null,
  details = null,
}) {
  if (!userId) throw new Error('userId obrigatório');
  if (!productId) throw new Error('productId obrigatório');
  if (!quantity || quantity < 1) throw new Error('quantity inválida');
  if (!saleMode || !['kit', 'produto'].includes(saleMode)) {
    const e = new Error('sale_mode inválido (use "kit" ou "produto")');
    e.status = 422;
    throw e;
  }

  const product = await getProduct(productId);
  if (!product) {
    const e = new Error('Produto não encontrado');
    e.status = 404;
    throw e;
  }

  // Validações por modo
  if (saleMode === 'kit') {
    if (product.tipo !== 'kit') {
      const e = new Error('Produto informado não é um kit');
      e.status = 422;
      throw e;
    }
    if (!options || typeof options !== 'object') {
      const e = new Error('Para kits, "options" (opcoes_json) é obrigatório');
      e.status = 422;
      throw e;
    }
  } else {
    // produto avulso
    if (!['bolo', 'doce', 'salgado'].includes(product.tipo)) {
      const e = new Error('Produto avulso precisa ser do tipo bolo/doce/salgado');
      e.status = 422;
      throw e;
    }
    if (!category || !['bolo', 'doce', 'salgado'].includes(category)) {
      const e = new Error('Para produto, "category" deve ser bolo/doce/salgado');
      e.status = 422;
      throw e;
    }
    if (category !== product.tipo) {
      const e = new Error(`Categoria enviada (${category}) não bate com o produto (${product.tipo})`);
      e.status = 422;
      throw e;
    }
    if (options) {
      const e = new Error('Produtos avulsos não aceitam "options"');
      e.status = 422;
      throw e;
    }
  }

  const cartId = await getOrCreateOpenCart(userId);
  const itemType = saleMode === 'kit' ? 'kit' : 'produto';

  // Merge:
  // - kit (com options): NÃO mescla (cada combinação vira uma linha)
  // - produto (sem options): mescla pelo mesmo produto
  if (saleMode === 'produto') {
    const [exist] = await db.query(
      `SELECT id, quantidade FROM carrinho_itens
       WHERE carrinho_id = ? AND item_type = ? AND item_id = ? LIMIT 1`,
      [cartId, itemType, productId]
    );

    if (exist?.[0]) {
      const novoTotal = exist[0].quantidade + quantity;
      await db.query(
        `UPDATE carrinho_itens
           SET quantidade = ?, updated_at = NOW()
         WHERE id = ?`,
        [novoTotal, exist[0].id]
      );
    } else {
      await db.query(
        `INSERT INTO carrinho_itens
         (carrinho_id, item_type, item_id, quantidade, opcoes_json, detalhes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [cartId, itemType, productId, quantity, null, details || null]
      );
    }
  } else {
    // kit
    await db.query(
      `INSERT INTO carrinho_itens
       (carrinho_id, item_type, item_id, quantidade, opcoes_json, detalhes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [cartId, itemType, productId, quantity, JSON.stringify(options), details || null]
    );
  }

  return await getCartSummary(cartId);
}

/**
 * Atualiza quantidade de uma linha do carrinho.
 * - op: "inc" | "dec"  (incrementa/decrementa de 1)
 * - quantity: número inteiro >= 0 para setar diretamente
 * Se o resultado final for <= 0, remove a linha.
 */
export async function updateItemQuantity({ userId, cartItemId, op, quantity }) {
  if (!userId) throw new Error('userId obrigatório');
  if (!cartItemId) {
    const e = new Error('cartItemId obrigatório');
    e.status = 422;
    throw e;
  }

  const cartId = await getOpenCartId(userId);
  if (!cartId) {
    const e = new Error('Carrinho aberto não encontrado');
    e.status = 404;
    throw e;
  }

  const [rows] = await db.query(
    `SELECT id, quantidade FROM carrinho_itens
      WHERE id = ? AND carrinho_id = ? LIMIT 1`,
    [cartItemId, cartId]
  );
  const line = rows?.[0];
  if (!line) {
    const e = new Error('Item não encontrado no seu carrinho');
    e.status = 404;
    throw e;
  }

  let newQty = line.quantidade;

  if (typeof quantity === 'number') {
    if (!Number.isInteger(quantity) || quantity < 0) {
      const e = new Error('quantity deve ser inteiro >= 0');
      e.status = 422;
      throw e;
    }
    newQty = quantity;
  } else if (op === 'inc') {
    newQty = line.quantidade + 1;
  } else if (op === 'dec') {
    newQty = line.quantidade - 1;
  } else {
    const e = new Error('Envie "op" (inc|dec) ou "quantity"');
    e.status = 422;
    throw e;
  }

  if (newQty <= 0) {
    // remove linha
    await db.query(`DELETE FROM carrinho_itens WHERE id = ?`, [cartItemId]);
  } else {
    await db.query(
      `UPDATE carrinho_itens
         SET quantidade = ?, updated_at = NOW()
       WHERE id = ?`,
      [newQty, cartItemId]
    );
  }

  return await getCartSummary(cartId);
}

/**
 * Remove uma linha específica do carrinho (carrinho_itens.id)
 */
export async function removeItemFromCart({ userId, cartItemId }) {
  if (!userId) throw new Error('userId obrigatório');
  if (!cartItemId) {
    const e = new Error('cartItemId obrigatório');
    e.status = 422;
    throw e;
  }

  const cartId = await getOpenCartId(userId);
  if (!cartId) {
    const e = new Error('Carrinho aberto não encontrado');
    e.status = 404;
    throw e;
  }

  // Confirma que a linha pertence ao carrinho do usuário
  const [rows] = await db.query(
    `SELECT id FROM carrinho_itens
      WHERE id = ? AND carrinho_id = ? LIMIT 1`,
    [cartItemId, cartId]
  );
  if (!rows?.[0]) {
    const e = new Error('Item não encontrado no seu carrinho');
    e.status = 404;
    throw e;
  }

  await db.query(`DELETE FROM carrinho_itens WHERE id = ?`, [cartItemId]);

  return await getCartSummary(cartId);
}

/**
 * Retorna resumo do carrinho (itens + total)
 */
export async function getCartSummary(cartId) {
  const [items] = await db.query(
    `SELECT i.id, i.item_type, i.item_id, i.quantidade,
            i.opcoes_json, i.detalhes,
            p.descricao, p.preco, p.imagem_url, p.tipo AS produto_tipo
       FROM carrinho_itens i
  LEFT JOIN produtos p ON p.id = i.item_id
      WHERE i.carrinho_id = ?
      ORDER BY i.id DESC`,
    [cartId]
  );

  const [sum] = await db.query(
    `SELECT COALESCE(SUM(i.quantidade * p.preco), 0) AS total
       FROM carrinho_itens i
  LEFT JOIN produtos p ON p.id = i.item_id
      WHERE i.carrinho_id = ?`,
    [cartId]
  );

  return {
    cart_id: cartId,
    total: Number(sum?.[0]?.total || 0),
    items: items.map((r) => ({
      id: r.id,
      item_type: r.item_type,
      item_id: r.item_id,
      quantidade: r.quantidade,
      opcoes: r.opcoes_json ? JSON.parse(r.opcoes_json) : null,
      detalhes: r.detalhes,
      produto: r.descricao
        ? {
            descricao: r.descricao,
            preco: Number(r.preco),
            imagem_url: r.imagem_url,
            tipo: r.produto_tipo,
          }
        : null,
    })),
  };
}

// Retorna o carrinho aberto do usuário (sem criar). Se não existir, retorna vazio.
export async function getUserOpenCart(userId) {
  if (!userId) throw new Error('userId obrigatório');

  const cartId = await getOpenCartId(userId);
  if (!cartId) {
    return {
      cart_id: null,
      total: 0,
      items: []
    };
    }
  return await getCartSummary(cartId);
}
