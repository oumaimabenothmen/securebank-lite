const { Pool } = require('pg');

// ✅ CORRECTION 1 : plus aucun identifiant dans le code.
// Les valeurs viennent des variables d'environnement (fichier .env non versionné).
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB
});

module.exports = pool;
