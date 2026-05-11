const socket = io('/presenter');

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

socket.on('welcome', (data) => {
    console.log('Bienvenue sur le serveur de jeu !', socket.id);
});

socket.on('disconnect', () => {
  console.log('Déconnecté du serveur');
});
