const path = require('path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { createClient } = require('redis');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('./db');

// ✅ CORRECTION 2 : la clé JWT vient de l'environnement. Sans clé, l'appli refuse de démarrer.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET manquant ou trop court (32 caractères minimum)');
}

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const app = express();

// L'appli est derrière le reverse proxy Caddy : on fait confiance à UN proxy pour
// connaître la vraie adresse IP du client (indispensable pour l'anti brute force).
app.set('trust proxy', 1);

// ✅ CORRECTION 3 : en-têtes de sécurité (CSP, anti-clickjacking, CORP, pas de X-Powered-By...)
// L'appli est désormais servie en HTTPS par Caddy : on garde la configuration complète
// de Helmet, y compris "upgrade-insecure-requests" et HSTS.
app.use(helmet());
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ✅ SUPERVISION : un journal JSON par requête (lu par Grafana Alloy, stocké dans Loki).
// JSON.stringify échappe les caractères spéciaux : pas d'injection dans les journaux.
function logEvent(event) {
  if (process.env.NODE_ENV === 'test') return;
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...event }));
}

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path === '/health') return; // sondes Kubernetes : trop de bruit
    logEvent({
      type: 'access',
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ip: req.ip,
      ua: req.get('user-agent') || '',
      ms: Date.now() - start
    });
  });
  next();
});

app.use(express.json({ limit: '10kb' }));
app.use(express.static(PUBLIC_DIR));

// --- Santé (utilisée par les tests, le pipeline et le HEALTHCHECK Docker) ---
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'SecureBank Lite' });
});

// ✅ AMÉLIORATION : anti brute force. 5 échecs de connexion maximum par IP
// toutes les 15 minutes ; les connexions réussies ne sont pas comptées.
//
// ✅ CORRECTION (découverte grâce à Grafana) : avec plusieurs copies de l'appli
// (réplicas Kubernetes), chaque copie comptait les échecs dans SA mémoire et
// l'attaquant n'était jamais bloqué. Le compteur est désormais PARTAGÉ dans Redis.
// Sans REDIS_URL (tests, développement), on garde le compteur en mémoire.
let loginStore;
if (process.env.REDIS_URL) {
  const redis = createClient({
    url: process.env.REDIS_URL,
    password: process.env.REDIS_PASSWORD,
    disableOfflineQueue: true // Redis indisponible : erreur immédiate, pas d'attente
  });
  redis.on('error', (err) => console.error(JSON.stringify({ type: 'error', source: 'redis', message: err.message })));
  redis.connect().catch(() => {}); // la reconnexion est automatique
  loginStore = new RedisStore({
    prefix: 'rl:login:',
    sendCommand: (...args) => redis.sendCommand(args)
  });
}

const loginLimiter = rateLimit({
  store: loginStore,
  // Si Redis est indisponible, la connexion est refusée (on échoue "fermé")
  passOnStoreError: false,
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_MAX_ATTEMPTS || 5),
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    logEvent({ type: 'security', event: 'login_rate_limited', ip: req.ip });
    res.status(options.statusCode).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  }
});

// --- Connexion ---
// ✅ CORRECTION 4 : requête paramétrée ($1) + mot de passe vérifié avec bcrypt.
app.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Requête invalide' });
    }

    const result = await pool.query(
      'SELECT id, username, password_hash FROM users WHERE username = $1',
      [username]
    );
    const user = result.rows[0];
    const ok = user && (await bcrypt.compare(password, user.password_hash));
    if (!ok) {
      // On journalise l'identifiant tenté (jamais le mot de passe)
      logEvent({ type: 'security', event: 'login_failed', username: username.slice(0, 50), ip: req.ip });
      return res.status(401).json({ error: 'Identifiants invalides' });
    }
    logEvent({ type: 'security', event: 'login_success', username: user.username, ip: req.ip });

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h'
    });
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    next(err);
  }
});

// --- Middleware d'authentification ---
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch (e) {
    res.status(401).json({ error: 'Token invalide' });
  }
}

function toId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// --- Consulter un compte ---
// ✅ CORRECTION 5 (IDOR) : le compte doit appartenir à l'utilisateur connecté.
app.get('/accounts/:id', auth, async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
    const result = await pool.query(
      'SELECT id, iban, balance FROM accounts WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (!result.rows[0]) {
      logEvent({ type: 'security', event: 'account_access_denied', user: req.user.id, account: id, ip: req.ip });
      return res.status(404).json({ error: 'Compte introuvable' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// --- Historique des opérations ---
// ✅ Même contrôle de propriété que ci-dessus.
app.get('/transactions/:accountId', auth, async (req, res, next) => {
  try {
    const id = toId(req.params.accountId);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
    const owner = await pool.query('SELECT 1 FROM accounts WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id
    ]);
    if (!owner.rows[0]) return res.status(404).json({ error: 'Compte introuvable' });
    const result = await pool.query(
      'SELECT from_account, to_account, amount, created_at FROM transactions WHERE from_account = $1 OR to_account = $1 ORDER BY created_at DESC LIMIT 10',
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

// --- Virement ---
// ✅ CORRECTION 6 : montant validé (> 0, max 2 décimales, plafond), compte source vérifié,
// solde vérifié, et tout est fait dans une transaction SQL (tout ou rien).
app.post('/transfer', auth, async (req, res, next) => {
  const body = req.body || {};
  const value = Number(body.amount);
  const from = toId(body.from);
  const to = toId(body.to);

  if (!Number.isFinite(value) || value <= 0 || value > 10000 || Math.round(value * 100) !== value * 100) {
    return res.status(400).json({ error: 'Montant invalide (entre 0,01 et 10 000 TND)' });
  }
  if (!from || !to || from === to) {
    return res.status(400).json({ error: 'Comptes invalides' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const debit = await client.query(
      'UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND user_id = $3 AND balance >= $1 RETURNING id',
      [value, from, req.user.id]
    );
    if (!debit.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Solde insuffisant ou compte non autorisé' });
    }
    const credit = await client.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2 RETURNING id', [
      value,
      to
    ]);
    if (!credit.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Compte bénéficiaire introuvable' });
    }
    await client.query('INSERT INTO transactions (from_account, to_account, amount) VALUES ($1, $2, $3)', [
      from,
      to,
      value
    ]);
    await client.query('COMMIT');
    res.json({ message: 'Virement effectué' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// --- Recherche ---
// ✅ CORRECTION 7 (XSS) : le serveur ne renvoie plus jamais la saisie dans le HTML.
// La page est statique ; le texte recherché est affiché par textContent (jamais interprété).
app.get('/search', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'search.html'));
});

// ✅ CORRECTION 8 : erreurs génériques côté client, détail uniquement dans les journaux serveur.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erreur interne' });
});

module.exports = app;
