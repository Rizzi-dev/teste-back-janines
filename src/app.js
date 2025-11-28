// src/app.js
import express from 'express';
import cors from 'cors';
import methodOverride from 'method-override';
import routes from './routes/index.js';
import db from './config/database.js';


const app = express();
app.get('/api/db-host', (req, res) => {
  res.json({
    DB_HOST: process.env.DB_HOST || null,
    DB_USER: process.env.DB_USER || null,
    DB_NAME: process.env.DB_NAME || null,
    hasPass: Boolean(process.env.DB_PASS && process.env.DB_PASS.length)
  });
});
app.get('/api/db-test', async (req, res) => {
  try {
    const ok = await db.test();
    if (ok) {
      return res.json({ status: 'ok', message: 'Conexão com o banco funcionando ✅' });
    }
    return res.status(500).json({ status: 'error', message: 'Conexão estabelecida, mas teste falhou ❌' });
  } catch (err) {
    console.error('DB test error:', err);
    return res.status(500).json({ status: 'error', message: err.message });
  }
});
// CORS global (dev)
app.use(cors({
  origin: ['http://localhost:5173'],
  credentials: true,
  methods: ['GET','HEAD','PUT','PATCH','POST','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-HTTP-Method-Override'],
  optionsSuccessStatus: 204,
}));

// Preflight e headers CORS em TODAS as reqs (garantia extra)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && origin === 'http://localhost:5173') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  const reqHeaders = req.headers['access-control-request-headers'];
  res.setHeader(
    'Access-Control-Allow-Headers',
    reqHeaders || 'Content-Type, Authorization, X-HTTP-Method-Override'
  );
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS'
  );

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Body parser
app.use(express.json());

// ✅ Habilita fallback via POST + X-HTTP-Method-Override: PATCH
// (precisa vir ANTES das rotas)
app.use(methodOverride('X-HTTP-Method-Override'));

// 🔒 Preflight dedicado para a rota de itens do carrinho
app.options('/api/cart/items/:itemId', (req, res) => {
  const origin = req.headers.origin;
  if (origin === 'http://localhost:5173') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  const reqHeaders = req.headers['access-control-request-headers'];
  res.setHeader(
    'Access-Control-Allow-Headers',
    reqHeaders || 'Content-Type, Authorization, X-HTTP-Method-Override'
  );
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS'
  );
  return res.sendStatus(204);
});

// Rotas da API
app.use('/api', routes);

export default app;
