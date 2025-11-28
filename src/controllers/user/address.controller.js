import { validationResult } from 'express-validator';
import {
  createAddress,
  getUserAddresses,
  updateAddressById,
  deleteAddressById,
  unsetMainAddressForUser,
} from '../../services/user/address.service.js';

export async function listAddresses(req, res) {
  try {
    const addresses = await getUserAddresses(req.user.id);
    return res.json(addresses);
  } catch (err) {
    console.error('listAddresses error:', err);
    return res.status(500).json({ error: 'Erro ao listar endereços' });
  }
}

export async function addAddress(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const userId = req.user.id;
    const { rua, complemento, bairro, numero, cep, is_main } = req.body;

    const existing = await getUserAddresses(userId);

    if (existing.length >= 3) {
      return res.status(400).json({ error: 'Você já possui o número máximo de endereços (3)' });
    }

    let finalIsMain = is_main;

    if (finalIsMain) {
      await unsetMainAddressForUser(userId);
    } else {
      const hasMain = existing.some(a => a.is_main === 1 || a.is_main === true);
      if (!hasMain && existing.length === 0) {
        finalIsMain = true;
      }
    }

    const address = await createAddress({
      user_id: userId,
      rua,
      complemento,
      bairro,
      numero,
      cep,
      is_main: finalIsMain ? 1 : 0,
    });

    return res.status(201).json(address);
  } catch (err) {
    console.error('addAddress error:', err);
    return res.status(500).json({ error: 'Erro ao adicionar endereço' });
  }
}

export async function updateAddress(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const userId = req.user.id;
    const addressId = req.params.id;
    const { rua, complemento, bairro, numero, cep, is_main } = req.body;

    const dataToUpdate = {};
    if (rua !== undefined) dataToUpdate.rua = rua;
    if (complemento !== undefined) dataToUpdate.complemento = complemento;
    if (bairro !== undefined) dataToUpdate.bairro = bairro;
    if (numero !== undefined) dataToUpdate.numero = numero;
    if (cep !== undefined) dataToUpdate.cep = cep;
    if (is_main !== undefined) dataToUpdate.is_main = is_main ? 1 : 0;

    if (is_main === true) {
      await unsetMainAddressForUser(userId);
    }

    const updated = await updateAddressById(userId, addressId, dataToUpdate);
    if (!updated) {
      return res.status(404).json({ error: 'Endereço não encontrado' });
    }

    return res.json(updated);
  } catch (err) {
    console.error('updateAddress error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar endereço' });
  }
}

export async function deleteAddress(req, res) {
  try {
    const userId = req.user.id;
    const addressId = req.params.id;

    const deleted = await deleteAddressById(userId, addressId);
    if (!deleted) {
      return res.status(404).json({ error: 'Endereço não encontrado' });
    }

    return res.status(204).send();
  } catch (err) {
    console.error('deleteAddress error:', err);
    return res.status(500).json({ error: 'Erro ao remover endereço' });
  }
}
