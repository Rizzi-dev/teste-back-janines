import { listProducts, getProductById } from '../../services/product/product.service.js';

export async function list(req, res) {
  try {
    const { q, tipo, page, limit } = req.query;
    const result = await listProducts({
      q: q?.toString().trim() || undefined,
      tipo: tipo?.toString().trim() || undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined
    });
    return res.json(result);
  } catch (err) {
    console.error('list products error:', err);
    return res.status(500).json({ error: 'Erro ao listar produtos' });
  }
}

export async function getOne(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id || id < 1) return res.status(422).json({ error: 'id inválido' });

    const product = await getProductById(id);
    if (!product) return res.status(404).json({ error: 'Produto não encontrado' });

    return res.json(product);
  } catch (err) {
    console.error('get product error:', err);
    return res.status(500).json({ error: 'Erro ao buscar produto' });
  }
}
