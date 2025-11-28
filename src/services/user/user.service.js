// src/services/user/user.service.js
import db from '../../config/database.js';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

function normalizeEmail(email) {
  return (email || '').trim().toLowerCase();
}

export async function findUserByEmail(email) {
  const norm = normalizeEmail(email);
  const [rows] = await db.query(
    `SELECT id, name, email, password,
            telefone, cpf, data_nascimento,
            created_at, updated_at
     FROM users
     WHERE email = ? LIMIT 1`,
    [norm]
  );
  return rows?.[0] || null;
}

export async function findUserById(id) {
  const [rows] = await db.query(
    `SELECT id, name, email, password,
            telefone, cpf, data_nascimento,
            created_at, updated_at
     FROM users
     WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows?.[0] || null;
}

export async function createUser({ name, email, password }) {
  const norm = normalizeEmail(email);
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const [result] = await db.query(
      `INSERT INTO users (name, email, password, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [name, norm, passwordHash]
    );

    return findUserById(result.insertId);
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      const dup = new Error('E-mail já cadastrado');
      dup.code = 'EMAIL_IN_USE';
      throw dup;
    }
    throw err;
  }
}

export async function checkPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

// novo: para PATCH /profile
export async function updateUserById(id, data) {
  if (!data || Object.keys(data).length === 0) {
    return findUserById(id);
  }

  // Normaliza email se estiver sendo atualizado
  if (data.email) {
    data.email = normalizeEmail(data.email);
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(data)) {
    fields.push(`${key} = ?`);
    values.push(value);
  }

  // atualiza updated_at também
  fields.push('updated_at = NOW()');

  values.push(id);

  const sql = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`;
  await db.query(sql, values);

  return findUserById(id);
}
