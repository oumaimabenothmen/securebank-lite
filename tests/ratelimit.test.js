const crypto = require('crypto');

process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const request = require('supertest');
const app = require('../src/app');

describe('Anti brute force sur /login', () => {
  test('après 5 échecs, la 6e tentative est bloquée (429)', async () => {
    const essai = () => request(app).post('/login').send({ username: 'admin', password: 123 });

    for (let i = 1; i <= 5; i++) {
      const res = await essai();
      expect(res.statusCode).toBe(400);
    }

    const bloque = await essai();
    expect(bloque.statusCode).toBe(429);
    expect(bloque.body.error).toContain('Trop de tentatives');
  });
});
