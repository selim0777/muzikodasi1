
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import sqlite3 from 'sqlite3';
import { Server } from 'socket.io';
import http from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const PORT = process.env.PORT || 5174;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

sqlite3.verbose();
const db = new sqlite3.Database(DB_PATH);

// Helpers
function run(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err){
      if (err) reject(err); else resolve(this);
    });
  });
}
function get(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row)=>{
      if (err) reject(err); else resolve(row);
    });
  });
}
function all(sql, params=[]) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows)=>{
      if (err) reject(err); else resolve(rows);
    });
  });
}

function authMiddleware(req, res, next){
  const token = req.cookies['token'];
  if (!token) return res.status(401).json({ error: 'not_authenticated' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch(e){
    return res.status(401).json({ error: 'invalid_token' });
  }
}

// Auth routes
app.post('/api/auth/register', async (req,res)=>{
  try {
    const { email, password, displayName } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'missing_fields' });
    const found = await get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (found) return res.status(400).json({ error: 'email_taken' });
    const hash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    const r = await run('INSERT INTO users (email, password_hash, display_name, created_at) VALUES (?,?,?,?)', [email.toLowerCase(), hash, displayName || '', now]);
    const user = await get('SELECT id, email, display_name FROM users WHERE id = ?', [r.lastID]);
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.cookie('token', token, { httpOnly: true, sameSite: 'lax' });
    res.json({ user });
  } catch(e){ res.status(500).json({ error: 'server_error', detail: e.message }); }
});

app.post('/api/auth/login', async (req,res)=>{
  try {
    const { email, password } = req.body;
    const user = await get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
    if (!user) return res.status(400).json({ error: 'invalid_credentials' });
    const ok = bcrypt.compareSync(password, user.password_hash);
    if (!ok) return res.status(400).json({ error: 'invalid_credentials' });
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.cookie('token', token, { httpOnly: true, sameSite: 'lax' });
    res.json({ user: { id: user.id, email: user.email, display_name: user.display_name } });
  } catch(e){ res.status(500).json({ error: 'server_error', detail: e.message }); }
});

app.post('/api/auth/logout', (req,res)=>{
  res.clearCookie('token');
  res.json({ ok: true });
});

app.get('/api/me', authMiddleware, async (req,res)=>{
  const user = await get('SELECT id, email, display_name FROM users WHERE id = ?', [req.user.id]);
  res.json({ user });
});

// Rooms
app.get('/api/rooms', async (req,res)=>{
  const rows = await all('SELECT * FROM rooms ORDER BY updated_at DESC', []);
  res.json({ rooms: rows });
});
app.post('/api/rooms', authMiddleware, async (req,res)=>{
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'missing_title' });
  const now = new Date().toISOString();
  await run('INSERT INTO rooms (owner_id, title, current_video_url, current_time, is_playing, updated_at) VALUES (?,?,?,?,?,?)',
    [req.user.id, title, null, 0, 0, now]);
  const row = await get('SELECT * FROM rooms ORDER BY updated_at DESC LIMIT 1');
  res.json({ room: row });
});

app.get('/api/rooms/:id', async (req,res)=>{
  const r = await get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'not_found' });
  res.json({ room: r });
});

app.put('/api/rooms/:id', authMiddleware, async (req,res)=>{
  const { current_video_url, current_time, is_playing } = req.body;
  const now = new Date().toISOString();
  const r0 = await get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!r0) return res.status(404).json({ error: 'not_found' });
  await run('UPDATE rooms SET current_video_url = COALESCE(?, current_video_url), current_time = COALESCE(?, current_time), is_playing = COALESCE(?, is_playing), updated_at = ? WHERE id = ?',
    [current_video_url, current_time, is_playing, now, req.params.id]);
  const r = await get('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  io.to('room:' + req.params.id).emit('room_state', r);
  res.json({ room: r });
});

// Socket.io
io.on('connection', (socket)=>{
  socket.on('join_room', (roomId)=>{
    socket.join('room:' + roomId);
  });
  socket.on('leave_room', (roomId)=>{
    socket.leave('room:' + roomId);
  });
});

// SPA fallback
app.get('*', (req,res)=>{
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

server.listen(PORT, ()=>{
  console.log('Server running on http://localhost:'+PORT);
});
