import { validationResult } from 'express-validator';
import { findUserById, updateUserById } from '../../services/user/user.service.js';

export async function getProfile(req, res) {
  try {
    const user = await findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      telefone: user.telefone,
      cpf: user.cpf,
      data_nascimento: user.data_nascimento,
    });
  } catch (err) {
    console.error('profile error:', err);
    return res.status(500).json({ error: 'Erro ao obter perfil' });
  }
}

export async function updateProfile(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    const { name, email, telefone, cpf, data_nascimento } = req.body;

    const dataToUpdate = {};
    if (name !== undefined) dataToUpdate.name = name;
    if (email !== undefined) dataToUpdate.email = email;
    if (telefone !== undefined) dataToUpdate.telefone = telefone;
    if (cpf !== undefined) dataToUpdate.cpf = cpf;
    if (data_nascimento !== undefined) dataToUpdate.data_nascimento = data_nascimento;

    const user = await updateUserById(req.user.id, dataToUpdate);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    return res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      telefone: user.telefone,
      cpf: user.cpf,
      data_nascimento: user.data_nascimento,
    });
  } catch (err) {
    console.error('updateProfile error:', err);
    return res.status(500).json({ error: 'Erro ao atualizar perfil' });
  }
}
