// ✅ textContent affiche le texte tel quel : un <script> tapé par l'utilisateur
// apparaît comme du texte et n'est jamais exécuté.
const q = new URLSearchParams(window.location.search).get('q') || '';
document.getElementById('query').textContent = q.slice(0, 100);
