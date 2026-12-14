const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');

if (!token || !user) {
  window.location.href = '/';
}

const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

// Dans les données de test, le compte N° X appartient à l'utilisateur N° X.
const accountId = user ? user.id : null;

function formatTND(value) {
  return Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showTransferMessage(message, ok) {
  const box = document.getElementById('transfer-alert');
  box.textContent = message;
  box.className = 'alert show ' + (ok ? 'alert-success' : 'alert-error');
}

async function loadAccount() {
  const res = await fetch('/accounts/' + accountId, { headers });
  if (res.status === 401) return logout();
  const acc = await res.json();
  document.getElementById('balance').textContent = formatTND(acc.balance || 0);
  document.getElementById('iban').textContent = (acc.iban || '').replace(/(.{4})/g, '$1 ').trim();
  document.getElementById('account-id').textContent = acc.id || '—';
}

async function loadTransactions() {
  const res = await fetch('/transactions/' + accountId, { headers });
  if (!res.ok) return;
  const rows = await res.json();
  const tbody = document.getElementById('transactions');
  if (!rows.length) return;
  tbody.innerHTML = '';
  rows.forEach((t) => {
    const out = t.from_account === accountId;
    const tr = document.createElement('tr');
    const cells = [
      new Date(t.created_at).toLocaleString('fr-FR'),
      'N° ' + t.from_account,
      'N° ' + t.to_account
    ];
    cells.forEach((text) => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    });
    const amount = document.createElement('td');
    amount.style.textAlign = 'right';
    amount.className = out ? 'amount-out' : 'amount-in';
    amount.textContent = (out ? '− ' : '+ ') + formatTND(t.amount) + ' TND';
    tr.appendChild(amount);
    tbody.appendChild(tr);
  });
}

document.getElementById('transfer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    from: accountId,
    to: Number(document.getElementById('to').value),
    amount: Number(document.getElementById('amount').value)
  };
  const res = await fetch('/transfer', { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json();
  showTransferMessage(data.message || data.error, res.ok);
  if (res.ok) {
    e.target.reset();
    loadAccount();
    loadTransactions();
  }
});

function logout() {
  localStorage.clear();
  window.location.href = '/';
}
document.getElementById('logout').addEventListener('click', logout);

if (user) {
  document.getElementById('username').textContent = user.username;
  document.getElementById('avatar').textContent = user.username.charAt(0);
  document.getElementById('greeting').textContent = 'Bonjour ' + user.username + ' 👋';
  loadAccount();
  loadTransactions();
}
