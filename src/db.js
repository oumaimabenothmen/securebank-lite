const { Pool } = require('pg');

// ⚠️ FAILLE 1 (secret en dur) : le mot de passe de la base est écrit dans le code.
// -> Gitleaks doit le détecter.
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: 5432,
  user: 'bankadmin',
  password: 'SuperSecretBank2026!',
  database: 'securebank'
});

module.exports = pool;
