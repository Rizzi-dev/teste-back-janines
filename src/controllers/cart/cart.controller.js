import { validationResult } from 'express-validator';
import {
  addItemToCart,
  removeItemFromCart,
  updateItemQuantity,
  getUserOpenCart
} from '../../services/cart/cart.service.js';

export async function getCart(req, res) {
  try {
    const userId = req.user.id;
    const result = await getUserOpenCart(userId);
    return res.json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao carregar carrinho' });
  }
}

export async function addItem(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const userId = req.user.id;
    const {
      product_id,
      sale_mode,     // "kit" | "produto"
      category,      // "bolo" | "doce" | "salgado" (quando sale_mode="produto")
      quantity,
      options,       // objeto (somente para kit)
      details,
    } = req.body;

    const result = await addItemToCart({
      userId,
      productId: Number(product_id),
      saleMode: sale_mode,
      category,
      quantity: Number(quantity) || 1,
      options: options || null,
      details: details || null,
    });

    return res.status(201).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao adicionar item' });
  }
}

export async function patchItemQuantity(req, res) {
  try {
    const cartItemId = Number(req.params.itemId);
    if (!cartItemId || cartItemId < 1) {
      return res.status(422).json({ error: 'itemId inválido' });
    }

    const { op, quantity } = req.body; // op: "inc" | "dec"; quantity: inteiro >= 0
    const userId = req.user.id;

    const result = await updateItemQuantity({
      userId,
      cartItemId,
      op,
      quantity: typeof quantity === 'number' ? Number(quantity) : undefined
    });

    return res.json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao atualizar quantidade' });
  }
}

export async function removeItem(req, res) {
  try {
    const cartItemId = Number(req.params.itemId);
    if (!cartItemId || cartItemId < 1) {
      return res.status(422).json({ error: 'itemId inválido' });
    }

    const userId = req.user.id;
    const result = await removeItemFromCart({ userId, cartItemId });

    return res.json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro ao remover item' });
  }
}
