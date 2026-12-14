const path = require('path');
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Interface web (page de connexion, tableau de bord, CSS, JS)
app.use(express.static(path.join(__dirname, '..', 'public')));

// ⚠️ FAILLE 2 (secret en dur) : clé de signature JWT dans le code.
const JWT_SECRET = 'ma-cle-jwt-tres-secrete-123';

// --- Santé (utilisée par les tests et le pipeline) ---
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'SecureBank Lite' });
});

// --- Connexion ---
// ⚠️ FAILLE 3 (injection SQL) : la requête est construite par concaténation.
// Exemple d'attaque : username = admin' --
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const query =
    "SELECT * FROM users WHERE username = '" + username +
    "' AND password = '" + password + "'";
  try {
    const result = await pool.query(query);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Identifiants invalides' });
    }
    const user = result.rows[0];
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    // ⚠️ FAILLE 4 (fuite d'information) : l'erreur SQL complète est renvoyée.
    res.status(500).json({ error: err.message });
  }
});

// --- Middleware d'authentification ---
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: 'Token invalide' });
  }
}

// --- Consulter un compte ---
// ⚠️ FAILLE 5 (IDOR) : aucun contrôle que le compte appartient à l'utilisateur connecté.
app.get('/accounts/:id', auth, async (req, res) => {
  const result = await pool.query('SELECT * FROM accounts WHERE id = $1', [req.params.id]);
  res.json(result.rows[0] || {});
});

// --- Virement ---
// ⚠️ FAILLE 6 (logique métier) : montant négatif accepté, pas de vérification du solde.
app.post('/transfer', auth, async (req, res) => {
  const { from, to, amount } = req.body;
  await pool.query('UPDATE accounts SET balance = balance - $1 WHERE id = $2', [amount, from]);
  await pool.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [amount, to]);
  await pool.query(
    'INSERT INTO transactions (from_account, to_account, amount) VALUES ($1, $2, $3)',
    [from, to, amount]
  );
  res.json({ message: 'Virement effectué' });
});

// --- Historique des opérations d'un compte ---
// ⚠️ Même problème d'IDOR : n'importe quel compte peut être consulté.
app.get('/transactions/:accountId', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM transactions WHERE from_account = $1 OR to_account = $1 ORDER BY created_at DESC LIMIT 10',
    [req.params.accountId]
  );
  res.json(result.rows);
});

// --- Recherche ---
// ⚠️ FAILLE 7 (XSS réfléchi) : la saisie de l'utilisateur est renvoyée sans échappement.
// Exemple d'attaque : /search?q=<script>alert(1)</script>
app.get('/search', (req, res) => {
  const q = req.query.q || '';
  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SecureBank Lite — Recherche</title>
  <link rel="stylesheet" href="/css/style.css">
</head>
<body>
  <header class="topbar">
    <div class="logo"><div class="logo-mark">SB</div><div>SecureBank Lite</div></div>
    <a class="btn btn-ghost" href="/dashboard.html">← Mon espace</a>
  </header>
  <main class="container">
    <div class="result-box">
      <h2>Résultats pour : ` + q + `</h2>
      <p class="page-sub">Aucune opération ne correspond à votre recherche.</p>
      <form class="search-bar" method="GET" action="/search">
        <input class="input" name="q" placeholder="Nouvelle recherche…">
        <button class="btn btn-primary" type="submit">Rechercher</button>
      </form>
    </div>
  </main>
</body>
</html>`);
});

module.exports = app;
