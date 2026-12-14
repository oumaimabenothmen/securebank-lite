const request = require('supertest');
const app = require('../src/app');

describe('SecureBank Lite', () => {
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

  test('GET /accounts/1 sans token est refusé', async () => {
    const res = await request(app).get('/accounts/1');
    expect(res.statusCode).toBe(401);
  });
});
