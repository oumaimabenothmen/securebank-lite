const form = document.getElementById('login-form');
const alertBox = document.getElementById('alert');

function showError(message) {
  alertBox.textContent = message;
  alertBox.classList.add('show');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  alertBox.classList.remove('show');

  const body = {
    username: document.getElementById('username').value,
    password: document.getElementById('password').value
  };

  try {
    const res = await fetch('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();

    if (!res.ok) {
      return showError(data.error || 'Connexion impossible');
    }

    // ⚠️ Token stocké dans localStorage (accessible à un script XSS).
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    window.location.href = '/dashboard.html';
  } catch (err) {
    showError('Serveur injoignable');
  }
});
