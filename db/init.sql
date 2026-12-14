-- Schéma de SecureBank Lite (v2 sécurisée)

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  -- ✅ CORRECTION 9 : mots de passe hachés avec bcrypt (coût 12), jamais en clair
  password_hash VARCHAR(100) NOT NULL
);

CREATE TABLE accounts (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  iban VARCHAR(34) NOT NULL,
  -- ✅ Le solde ne peut jamais devenir négatif, même en cas de bug applicatif
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0)
);

CREATE TABLE transactions (
  id SERIAL PRIMARY KEY,
  from_account INT NOT NULL REFERENCES accounts(id),
  to_account INT NOT NULL REFERENCES accounts(id),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Données de démonstration
-- oumaima / oumaima2026 — sami / sami2026 — admin : mot de passe aléatoire non communiqué
INSERT INTO users (username, password_hash) VALUES
  ('admin',   '$2b$12$UqT6DsGaH40eqq81wm2PjuGYJptZWa1ka0sbMdCC7tMikhzxJ.UlC'),
  ('oumaima', '$2b$12$.JmKug866oy618ZsYVtyOupnHterFZL6d.SL7a21tMZJDRvCXjRNS'),
  ('sami',    '$2b$12$gf28S.YGza0O9CJsLXdk0OPqZths.w3yA0kAtSP4aWB6F./ipqWB6');

INSERT INTO accounts (user_id, iban, balance) VALUES
  (1, 'TN5910000000000000000001', 100000.00),
  (2, 'TN5910000000000000000002', 2500.00),
  (3, 'TN5910000000000000000003', 1800.00);
