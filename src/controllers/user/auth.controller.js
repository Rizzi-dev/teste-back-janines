// controllers/user/auth.controller.js
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import {
  createUser,
  findUserByEmail,
  checkPassword,
} from '../../services/user/user.service.js';

function signToken(user) {
  const payload = { sub: user.id, email: user.email };
  const opts = { expiresIn: process.env.JWT_EXPIRES || '1d' };
  return jwt.sign(payload, process.env.JWT_SECRET, opts);
}

export async function register(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const { name, email, password } = req.body;

    const exists = await findUserByEmail(email);
    if (exists) return res.status(409).json({ error: 'E-mail já cadastrado' });

    const user = await createUser({ name, email, password });
    const token = signToken(user);

    return res.status(201).json({
      user: { id: user.id, name: user.name, email: user.email },
      token,
    });
  } catch (err) {
    console.error('register error:', err);
    return res.status(500).json({ error: 'Erro ao registrar' });
  }
}

export async function login(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    const { email, password } = req.body;

    const user = await findUserByEmail(email);
    if (!user) return res.status(401).json({ error: 'Credenciais inválidas' });

    const ok = await checkPassword(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Credenciais inválidas' });

    const token = signToken(user);

    return res.json({
      user: { id: user.id, name: user.name, email: user.email },
      token,
    });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ error: 'Erro ao autenticar' });
  }
}

export async function me(req, res) {
  // req.user é preenchido pelo authMiddleware
  return res.json({ user: req.user });
}
