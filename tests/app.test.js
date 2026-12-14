const crypto = require('crypto');

// Clé aléatoire générée pour les tests : aucun secret écrit en dur.
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');

const token = jwt.sign({ id: 2, username: 'oumaima' }, process.env.JWT_SECRET, {
  algorithm: 'HS256',
  expiresIn: '5m'
});
const authHeader = { Authorization: 'Bearer ' + token };

describe('SecureBank Lite v2 — fonctionnel', () => {
  test('GET /health répond 200', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test("GET / affiche la page d'accueil", async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('SecureBank Lite');
  });
});

describe('SecureBank Lite v2 — sécurité', () => {
  test('les en-têtes de sécurité sont présents', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['permissions-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test("XSS : /search ne renvoie jamais la saisie de l'utilisateur", async () => {
    const res = await request(app).get('/search?q=<script>alert(1)</script>');
    expect(res.statusCode).toBe(200);
    expect(res.text).not.toContain('<script>alert(1)</script>');
  });

  test('un compte sans token est refusé', async () => {
    const res = await request(app).get('/accounts/1');
    expect(res.statusCode).toBe(401);
  });

  test('un token signé avec une autre clé est refusé', async () => {
    const forged = jwt.sign({ id: 1, username: 'admin' }, 'cle-de-l-attaquant');
    const res = await request(app).get('/accounts/1').set('Authorization', 'Bearer ' + forged);
    expect(res.statusCode).toBe(401);
  });

  test('un identifiant de compte invalide est rejeté', async () => {
    const res = await request(app).get('/accounts/1%20OR%201=1').set(authHeader);
    expect(res.statusCode).toBe(400);
  });

  test('un virement négatif est refusé', async () => {
    const res = await request(app).post('/transfer').set(authHeader).send({ from: 2, to: 3, amount: -500 });
    expect(res.statusCode).toBe(400);
  });

  test('un virement avec un montant non numérique est refusé', async () => {
    const res = await request(app).post('/transfer').set(authHeader).send({ from: 2, to: 3, amount: '1e9' });
    expect(res.statusCode).toBe(400);
  });

  test('la connexion refuse un identifiant qui n’est pas du texte', async () => {
    const res = await request(app).post('/login').send({ username: { $ne: null }, password: 'x' });
    expect(res.statusCode).toBe(400);
  });
});
