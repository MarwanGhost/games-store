const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3000;
const db = new DatabaseSync(path.join(__dirname, 'store.db'));



db.exec(`
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY, title TEXT, genre TEXT,
  price REAL, rating REAL, description TEXT, color TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT, total REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (order_id INTEGER, game_id INTEGER, price REAL);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, salt TEXT, hash TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER);
CREATE TABLE IF NOT EXISTS library (user_id INTEGER, game_id INTEGER, PRIMARY KEY (user_id, game_id));
`);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function getUser(req) {
  const m = (req.headers.cookie || '').match(/token=([a-f0-9]+)/);
  if (!m) return null;
  return db.prepare(
    'SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?'
  ).get(m[1]) || null;
}

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)')
    .run(token, userId, Date.now());
  res.setHeader('Set-Cookie', `token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`);
}

// Sample data (prices are examples, change them freely)
const seed = [
  [1, 'The Witcher 3: Wild Hunt', 'RPG', 29.99, 9.7, 'Hunt monsters in a huge open world as Geralt of Rivia.', '#7f1d1d'],
  [2, 'Elden Ring', 'RPG', 59.99, 9.5, 'Explore the Lands Between in a tough open-world adventure.', '#a16207'],
  [3, 'Cyberpunk 2077', 'RPG', 49.99, 8.6, 'A futuristic open-world story set in Night City.', '#ca8a04'],
  [4, 'Hades', 'Action', 24.99, 9.6, 'Fight out of the Underworld in this fast roguelike.', '#b91c1c'],
  [5, 'Hollow Knight', 'Action', 14.99, 9.5, 'Explore a vast bug kingdom in this hand-drawn adventure.', '#1e3a8a'],
  [6, 'Celeste', 'Indie', 19.99, 9.4, 'Climb a mountain in a precise, heartfelt platformer.', '#be185d'],
  [7, 'Stardew Valley', 'Simulation', 14.99, 9.6, 'Restore your grandfather\'s farm and build a new life.', '#15803d'],
  [8, 'Terraria', 'Indie', 9.99, 9.4, 'Dig, build and fight in a 2D sandbox world.', '#0e7490'],
  [9, 'Portal 2', 'Puzzle', 9.99, 9.7, 'Solve mind-bending puzzles with the portal gun.', '#0369a1'],
  [10, 'Red Dead Redemption 2', 'Action', 59.99, 9.4, 'Live the outlaw life in the American frontier.', '#9a3412'],
  [11, 'Civilization VI', 'Strategy', 29.99, 8.8, 'Build an empire that stands the test of time.', '#4d7c0f'],
  [12, 'Forza Horizon 5', 'Racing', 39.99, 9.0, 'Race across a huge open-world Mexico.', '#c2410c'],
];

if (db.prepare('SELECT COUNT(*) AS n FROM games').get().n === 0) {
  const ins = db.prepare('INSERT INTO games VALUES (?, ?, ?, ?, ?, ?, ?)');
  seed.forEach((g) => ins.run(...g));
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Max 10 failed login/signup attempts per IP every 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'Too many attempts, try again in 15 minutes' },
});

// Return the value only if it is a string, otherwise the fallback
const text = (value, fallback = '') => (typeof value === 'string' ? value : fallback);



// List games (optional ?search= and ?genre=)
app.get('/api/games', (req, res) => {
  const search = text(req.query.search);
  const genre = text(req.query.genre);
  const sort = text(req.query.sort, 'rating');
  let sql = 'SELECT * FROM games WHERE title LIKE ?';
  const params = [`%${search}%`];
  if (genre) {
    sql += ' AND genre = ?';
    params.push(genre);
  }
  const orders = {
    rating: 'rating DESC',
    cheap: 'price ASC',
    expensive: 'price DESC',
    name: 'title ASC',
  };
  sql += ' ORDER BY ' + (Object.hasOwn(orders, sort) ? orders[sort] : orders.rating);
  res.json(db.prepare(sql).all(...params));
});

// Genres for the filter buttons
app.get('/api/genres', (req, res) => {
  res.json(db.prepare('SELECT DISTINCT genre FROM games ORDER BY genre').all());
});

// Create a new account and log in
app.post('/api/signup', authLimiter, (req, res) => {
  const email = text(req.body.email).trim().toLowerCase();
  const password = text(req.body.password);
  if (!email.includes('@') || password.length < 6) {
    return res.status(400).json({ error: 'Valid email and a password of 6+ characters required' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const r = db.prepare('INSERT INTO users (email, salt, hash) VALUES (?, ?, ?)')
    .run(email, salt, hashPassword(password, salt));
  startSession(res, Number(r.lastInsertRowid));
  res.status(201).json({ email });
});

app.post('/api/login', authLimiter, (req, res) => {
  const email = text(req.body.email).trim().toLowerCase();
  const password = text(req.body.password);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const bad = () => res.status(401).json({ error: 'Wrong email or password' });
  if (!user) return bad();
  const attempt = Buffer.from(hashPassword(password, user.salt), 'hex');
  if (!crypto.timingSafeEqual(attempt, Buffer.from(user.hash, 'hex'))) return bad();
  startSession(res, user.id);
  res.json({ email });
});

app.post('/api/logout', (req, res) => {
  const m = (req.headers.cookie || '').match(/token=([a-f0-9]+)/);
  if (m) db.prepare('DELETE FROM sessions WHERE token = ?').run(m[1]);
  res.setHeader('Set-Cookie', 'token=; Path=/; Max-Age=0');
  res.json({ success: true });
});

app.get('/api/me', (req, res) => res.json(getUser(req)));

app.get('/api/library', (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Please login first' });
  res.json(db.prepare(
    'SELECT games.* FROM library JOIN games ON games.id = library.game_id WHERE library.user_id = ?'
  ).all(user.id));
});



app.post('/api/orders', (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(401).json({ error: 'Please login first' });
  const ids = [...new Set((Array.isArray(req.body.gameIds) ? req.body.gameIds : []).map(Number))];
  const getGame = db.prepare('SELECT id, price FROM games WHERE id = ?');
  const owned = db.prepare('SELECT 1 FROM library WHERE user_id = ? AND game_id = ?');
  const games = ids.map((id) => getGame.get(id)).filter((g) => g && !owned.get(user.id, g.id));
  if (games.length === 0) return res.status(400).json({ error: 'Nothing new to buy' });

  const total = games.reduce((sum, g) => sum + g.price, 0);
  const addItem = db.prepare('INSERT INTO order_items VALUES (?, ?, ?)');
  const addLib = db.prepare('INSERT OR IGNORE INTO library VALUES (?, ?)');

  db.exec('BEGIN');
  try {
    const order = db.prepare('INSERT INTO orders (email, total) VALUES (?, ?)').run(user.email, total);
    games.forEach((g) => {
      addItem.run(order.lastInsertRowid, g.id, g.price);
      addLib.run(user.id, g.id);
    });
    db.exec('COMMIT');
    res.status(201).json({ orderId: Number(order.lastInsertRowid), total });
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Checkout failed:', err);
    res.status(500).json({ error: 'Checkout failed, please try again' });
  }
});

// Add created_at to old databases (ignore the error if it already exists)
try { db.exec('ALTER TABLE sessions ADD COLUMN created_at INTEGER'); } catch (e) {}

function cleanSessions() {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  db.prepare('DELETE FROM sessions WHERE created_at IS NULL OR created_at < ?').run(weekAgo);
}
cleanSessions();
setInterval(cleanSessions, 60 * 60 * 1000);


// Log the real error on the server, send only a short message to the client
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? 'Invalid request' : 'Something went wrong' });
});

app.listen(PORT, () => console.log(`Store running at http://localhost:${PORT}`));