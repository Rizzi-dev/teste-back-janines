import db from '../../config/database.js';

/**
 * Lista produtos com filtros opcionais.
 * Suporte especial:
 *  - tipo=promocoes -> retorna APENAS ids (33,35)
 *
 * @param {Object} params
 * @param {string} [params.q]      - termo de busca (descricao)
 * @param {string} [params.tipo]   - "bolo" | "doce" | "salgado" | "kit" | "promocoes"
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 */
export async function listProducts({ q, tipo, page = 1, limit = 20 }) {
  const pageInt = Number.isFinite(Number(page)) ? Math.max(1, Number(page)) : 1;
  const limitInt = Number.isFinite(Number(limit)) ? Math.max(1, Number(limit)) : 20;
  const offsetInt = (pageInt - 1) * limitInt;

  const args = [];
  const where = [];

  if (q) {
    where.push(`p.descricao LIKE ?`);
    args.push(`%${q}%`);
  }

  // 🔸 MODO ESPECIAL "promocoes": força WHERE pelos ids 33 e 35
  if (tipo === 'promocoes') {
    where.push(`p.id IN (33, 35)`);
  } else if (tipo && ['bolo', 'doce', 'salgado', 'kit'].includes(tipo)) {
    where.push(`p.tipo = ?`);
    args.push(tipo);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  // total
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM produtos p ${whereSql}`,
    args
  );
  const total = Number(countRows?.[0]?.total || 0);

  // dados
  // inclui coluna 'promocao' calculada: 1 para ids 33 e 35 (promoções),
  // senão usa COALESCE(p.promocao, 0) se existir a coluna na tabela.
  const [rows] = await db.query(
    `SELECT 
        p.id,
        p.descricao,
        p.preco,
        p.tipo,
        p.imagem_url,
        CASE 
          WHEN p.id IN (33, 35) THEN 1
          ELSE COALESCE(p.promocao, 0)
        END AS promocao
       FROM produtos p
       ${whereSql}
   ORDER BY p.id ASC
      LIMIT ${limitInt} OFFSET ${offsetInt}`,
    args
  );

  return {
    page: pageInt,
    limit: limitInt,
    total,
    items: rows.map(r => ({
      id: r.id,
      descricao: r.descricao,
      preco: Number(r.preco),
      tipo: r.tipo,
      imagem_url: r.imagem_url,
      promocao: Number(r.promocao) || 0,
    }))
  };
}

export async function getProductById(id) {
  const [rows] = await db.query(
    `SELECT 
        p.id,
        p.descricao,
        p.preco,
        p.tipo,
        p.imagem_url,
        CASE 
          WHEN p.id IN (33, 35) THEN 1
          ELSE COALESCE(p.promocao, 0)
        END AS promocao
       FROM produtos p
      WHERE p.id = ? LIMIT 1`,
    [id]
  );
  const r = rows?.[0];
  if (!r) return null;

  return {
    id: r.id,
    descricao: r.descricao,
    preco: Number(r.preco),
    tipo: r.tipo,
    imagem_url: r.imagem_url,
    promocao: Number(r.promocao) || 0,
  };
}
