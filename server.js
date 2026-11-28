// Pinnacle Survey & Environmental Services — website + /ops blog uploader
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'); // on Railway: mount a volume and set DATA_DIR=/data
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const POSTS_FILE = path.join(DATA_DIR, 'posts.json');
const OPS_PASSWORD = process.env.OPS_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!OPS_PASSWORD) console.warn('⚠ OPS_PASSWORD is not set — /ops sign-in is disabled until you set it.');

// ---------- posts store (a JSON file on the volume) ----------
function readPosts() {
  try { return JSON.parse(fs.readFileSync(POSTS_FILE, 'utf8')); } catch { return []; }
}
function writePosts(posts) {
  const tmp = POSTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(posts, null, 2));
  fs.renameSync(tmp, POSTS_FILE);
}

// ---------- auth: signed, http-only cookie ----------
const sign = (v) => crypto.createHmac('sha256', SECRET).update(String(v)).digest('hex');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
function makeToken() { const exp = Date.now() + 7 * 864e5; return `${exp}.${sign(exp)}`; }
function validToken(t) {
  if (!t) return false;
  const [exp, sig] = t.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
function getCookie(req, name) {
  const hit = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}
const isAuthed = (req) => validToken(getCookie(req, 'ops'));
function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  res.status(401).json({ error: 'Please sign in again.' });
}

// simple login throttle: 8 tries per 15 min per IP
const attempts = new Map();
function throttled(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60e3);
  attempts.set(ip, a);
  return a.length >= 8;
}

// ---------- uploads ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) return cb(null, true);
    cb(new Error('Only JPG, PNG, WEBP or GIF pictures are allowed. (iPhone HEIC photos: set Camera → Formats → Most Compatible.)'));
  },
});

// ---------- app ----------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '50kb' }));

app.get('/api/posts', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 100);
  const posts = readPosts().sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  res.json(posts);
});

app.get('/api/me', (req, res) => res.json({ signedIn: isAuthed(req), configured: !!OPS_PASSWORD }));

app.post('/api/login', (req, res) => {
  const ip = req.ip;
  if (!OPS_PASSWORD) return res.status(503).json({ error: 'OPS_PASSWORD is not set on the server yet.' });
  if (throttled(ip)) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });
  const ok = crypto.timingSafeEqual(sha(req.body?.password || ''), sha(OPS_PASSWORD));
  if (!ok) { attempts.get(ip).push(Date.now()); return res.status(401).json({ error: 'Wrong password.' }); }
  attempts.delete(ip);
  res.setHeader('Set-Cookie', `ops=${makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${req.secure ? '; Secure' : ''}`);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'ops=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.post('/api/posts', requireAuth, upload.array('images', 10), (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 140);
  const caption = String(req.body.caption || '').trim().slice(0, 2000);
  const files = req.files || [];
  if (!title || !files.length) {
    files.forEach((f) => fs.unlink(f.path, () => {}));
    return res.status(400).json({ error: 'Add a title and at least one picture.' });
  }
  const post = { id: crypto.randomBytes(8).toString('hex'), title, caption, images: files.map((f) => f.filename), createdAt: Date.now() };
  const posts = readPosts();
  posts.push(post);
  writePosts(posts);
  res.json(post);
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const posts = readPosts();
  const post = posts.find((p) => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  post.images.forEach((img) => fs.unlink(path.join(UPLOAD_DIR, path.basename(img)), () => {}));
  writePosts(posts.filter((p) => p.id !== post.id));
  res.json({ ok: true });
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/ops', (req, res) => res.sendFile(path.join(__dirname, 'public', 'ops.html')));

app.use((err, req, res, next) => {
  if (req.files) req.files.forEach((f) => fs.unlink(f.path, () => {}));
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Each picture must be under 15 MB.'
    : err.code === 'LIMIT_FILE_COUNT' ? 'Maximum 10 pictures per post.' : err.message;
  res.status(400).json({ error: msg });
});
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

app.listen(PORT, () => console.log(`Pinnacle site running on http://localhost:${PORT}`));
