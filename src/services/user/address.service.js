import db from '../../config/database.js';

export async function getUserAddresses(userId) {
  const [rows] = await db.query(
    `SELECT id, user_id, rua, complemento, bairro,
            numero, cep, is_main,
            created_at, updated_at
     FROM addresses
     WHERE user_id = ?
     ORDER BY is_main DESC, created_at DESC`,
    [userId]
  );
  return rows;
}

export async function unsetMainAddressForUser(userId) {
  await db.query(
    'UPDATE addresses SET is_main = 0 WHERE user_id = ? AND is_main = 1',
    [userId]
  );
}

export async function createAddress(data) {
  const {
    user_id,
    rua,
    complemento,
    bairro,
    numero,
    cep,
    is_main,
  } = data;

  const [result] = await db.query(
    `INSERT INTO addresses
      (user_id, rua, complemento, bairro, numero, cep, is_main, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [user_id, rua, complemento || null, bairro, numero, cep, is_main ? 1 : 0]
  );

  const [rows] = await db.query(
    `SELECT id, user_id, rua, complemento, bairro,
            numero, cep, is_main, created_at, updated_at
     FROM addresses
     WHERE id = ?`,
    [result.insertId]
  );

  return rows?.[0] || null;
}

export async function updateAddressById(userId, addressId, data) {
  if (!data || Object.keys(data).length === 0) {
    const [rows] = await db.query(
      `SELECT id, user_id, rua, complemento, bairro,
              numero, cep, is_main, created_at, updated_at
       FROM addresses
       WHERE id = ? AND user_id = ?`,
      [addressId, userId]
    );
    return rows?.[0] || null;
  }

  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(data)) {
    fields.push(`${key} = ?`);
    values.push(value);
  }

  fields.push('updated_at = NOW()');
  values.push(addressId, userId);

  const sql = `UPDATE addresses SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`;
  const [result] = await db.query(sql, values);

  if (result.affectedRows === 0) {
    return null;
  }

  const [rows] = await db.query(
    `SELECT id, user_id, rua, complemento, bairro,
            numero, cep, is_main, created_at, updated_at
     FROM addresses
     WHERE id = ? AND user_id = ?`,
    [addressId, userId]
  );

  return rows?.[0] || null;
}

export async function deleteAddressById(userId, addressId) {
  const [result] = await db.query(
    'DELETE FROM addresses WHERE id = ? AND user_id = ?',
    [addressId, userId]
  );
  return result.affectedRows > 0;
}
