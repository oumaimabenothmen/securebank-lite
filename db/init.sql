-- Schéma de SecureBank Lite (v1 volontairement vulnérable)

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  -- ⚠️ FAILLE 8 : mots de passe stockés en clair (pas de hash bcrypt)
  password VARCHAR(100) NOT NULL
);

CREATE TABLE accounts (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  iban VARCHAR(34) NOT NULL,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE transactions (
  id SERIAL PRIMARY KEY,
  from_account INT REFERENCES accounts(id),
  to_account INT REFERENCES accounts(id),
  amount NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Données de test
INSERT INTO users (username, password) VALUES
  ('admin', 'admin123'),
  ('oumaima', 'oumaima2026'),
  ('sami', 'sami2026');

INSERT INTO accounts (user_id, iban, balance) VALUES
  (1, 'TN5910000000000000000001', 100000.00),
  (2, 'TN5910000000000000000002', 2500.00),
  (3, 'TN5910000000000000000003', 1800.00);
