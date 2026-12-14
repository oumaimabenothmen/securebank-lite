const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`SecureBank Lite démarrée sur http://localhost:${PORT}`);
});
