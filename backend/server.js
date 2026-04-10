require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('redis');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json());

// ── DB & Cache connections ──────────────────────────────────────────────────

let db;
let cache;

async function connectMySQL() {
  for (let i = 0; i < 10; i++) {
    try {
      db = await mysql.createPool({
        host:     process.env.MYSQL_HOST     || 'localhost',
        port:     process.env.MYSQL_PORT     || 3306,
        user:     process.env.MYSQL_USER     || 'shopkart',
        password: process.env.MYSQL_PASSWORD || 'shopkart123',
        database: process.env.MYSQL_DATABASE || 'shopkart',
        waitForConnections: true,
        connectionLimit: 10,
      });
      await db.query('SELECT 1');
      console.log('MySQL connected');
      return;
    } catch (err) {
      console.log(`MySQL not ready, retrying in 3s... (${i+1}/10)`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  throw new Error('Could not connect to MySQL');
}

async function connectRedis() {
  cache = createClient({
    socket: {
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
    }
  });
  cache.on('error', err => console.error('Redis error:', err));
  await cache.connect();
  console.log('Redis connected');
}

// ── Health ──────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/ready', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'not ready' });
  }
});

// ── Products ────────────────────────────────────────────────────────────────

app.get('/api/products', async (req, res) => {
  try {
    const cacheKey = 'products:all';
    const cached = await cache.get(cacheKey);
    if (cached) {
      return res.json({ source: 'cache', data: JSON.parse(cached) });
    }
    const [rows] = await db.query('SELECT * FROM products WHERE in_stock = 1 ORDER BY id');
    await cache.setEx(cacheKey, 60, JSON.stringify(rows));
    res.json({ source: 'db', data: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Cart (stored in Redis) ──────────────────────────────────────────────────

app.get('/api/cart/:sessionId', async (req, res) => {
  try {
    const data = await cache.get(`cart:${req.params.sessionId}`);
    res.json(data ? JSON.parse(data) : []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/cart/:sessionId', async (req, res) => {
  try {
    const { productId, quantity } = req.body;
    if (!productId || !quantity) return res.status(400).json({ error: 'productId and quantity required' });

    const [rows] = await db.query('SELECT * FROM products WHERE id = ?', [productId]);
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });

    const cartKey = `cart:${req.params.sessionId}`;
    const existing = await cache.get(cartKey);
    const cart = existing ? JSON.parse(existing) : [];

    const idx = cart.findIndex(i => i.productId === productId);
    if (idx >= 0) {
      cart[idx].quantity += quantity;
    } else {
      cart.push({ productId, name: rows[0].name, price: rows[0].price, quantity });
    }

    await cache.setEx(cartKey, 3600, JSON.stringify(cart));
    res.json(cart);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/cart/:sessionId/:productId', async (req, res) => {
  try {
    const cartKey = `cart:${req.params.sessionId}`;
    const existing = await cache.get(cartKey);
    const cart = existing ? JSON.parse(existing).filter(i => i.productId != req.params.productId) : [];
    await cache.setEx(cartKey, 3600, JSON.stringify(cart));
    res.json(cart);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Orders ──────────────────────────────────────────────────────────────────

app.post('/api/orders', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { sessionId, customerName, customerEmail, address } = req.body;
    if (!sessionId || !customerName || !customerEmail) {
      return res.status(400).json({ error: 'sessionId, customerName, customerEmail required' });
    }

    const cartData = await cache.get(`cart:${sessionId}`);
    const cart = cartData ? JSON.parse(cartData) : [];
    if (!cart.length) return res.status(400).json({ error: 'Cart is empty' });

    const total = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO orders (customer_name, customer_email, address, total, status) VALUES (?,?,?,?,?)',
      [customerName, customerEmail, address || '', total, 'pending']
    );
    const orderId = result.insertId;

    for (const item of cart) {
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, product_name, price, quantity) VALUES (?,?,?,?,?)',
        [orderId, item.productId, item.name, item.price, item.quantity]
      );
    }

    await conn.commit();
    await cache.del(`cart:${sessionId}`);

    res.status(201).json({ orderId, total, message: 'Order placed successfully' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/orders/:id', async (req, res) => {
  try {
    const [orders] = await db.query('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!orders.length) return res.status(404).json({ error: 'Order not found' });
    const [items] = await db.query('SELECT * FROM order_items WHERE order_id = ?', [req.params.id]);
    res.json({ ...orders[0], items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Boot ────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;

(async () => {
  await connectMySQL();
  await connectRedis();
  app.listen(PORT, () => console.log(`ShopKart API running on port ${PORT}`));
})();
