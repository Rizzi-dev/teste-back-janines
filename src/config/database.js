// src/config/database.js
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'url';
import path from 'path';

// Garante que o .env na raiz do projeto será lido
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const {
  DB_HOST,
  DB_USER,
  DB_PASS,
  DB_NAME,
  DB_PORT = '3306',
  DB_SSL = 'false',              // 'true' para ativar SSL (RDS)
  DB_CONN_TIMEOUT = '10000',     // ms
  DB_KEEPALIVE = 'true'          // mantém TCP keep-alive
} = process.env;

if (!DB_HOST || !DB_USER || !DB_PASS || !DB_NAME) {
  console.warn('⚠️ Variáveis de ambiente de banco ausentes. Verifique seu .env');
}

// SSL simples (útil para RDS). Se precisar usar CA, troque por { ca: fs.readFileSync('...') }
const ssl =
  String(DB_SSL).toLowerCase() === 'true'
    ? { rejectUnauthorized: false }
    : undefined;

const pool = await mysql.createPool({
  host: DB_HOST,
  port: Number(DB_PORT),
  user: DB_USER,
  password: DB_PASS,
  database: DB_NAME,

  // Pool
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,

  // Conexão
  connectTimeout: Number(DB_CONN_TIMEOUT),

  // TCP keep-alive
  enableKeepAlive: String(DB_KEEPALIVE).toLowerCase() === 'true',

  // SSL (ex.: AWS RDS)
  ssl
});

// padroniza para ter .query similar ao pg
pool.query = (...args) => pool.execute(...args);

// helper opcional para healthcheck
pool.test = async () => {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return Array.isArray(rows) && rows[0]?.ok === 1;
};

export default pool;
