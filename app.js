// cd C:\wamp64\www\karaoke

// =============================
// ========== MODULES ==========
// =============================

// git init
// git status
// git add .
// git status

// git commit -m "first commit"
// git branch -M main
// git remote add origin https://github.com/jusko59/karaoke.git
// git push -u origin main

require("dotenv").config();

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const pool = require("./config/db");
const path = require("path");
const morgan = require("morgan");

// ========================================
// ========== VARIABLES GLOBALES ==========
// ========================================

const app = express();
const server = http.createServer(app);
const PORT = Number(process.env.PORT || 3000);
const io = new Server(server);
const ioPlayer = io.of("/player");
const ioPresenter = io.of("/presenter");
const viewsPath = path.join(__dirname, "views");

let players = {};
// players[socket.id] = {
//   pseudo
// }

// =================================
// ========== MIDDLEWARES ==========
// =================================

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(morgan("dev"));

app.use("/css", express.static(path.join(__dirname, "public/css")));
app.use("/js", express.static(path.join(__dirname, "public/js")));

// app.use((req, res, next) => {
//   console.log(`Page player visitée.`);
//   next();
// });

// app.use(`/presenter`, (req, res, next) => {
//   console.log(`Page presenter visitée.`);
//   next();
// });

// ============================
// ========== ROUTES ==========
// ============================

app.get("/", (req, res) => {
  res.sendFile(path.join(viewsPath, "index.html"));
});

app.get("/presenter", (req, res) => {
  res.sendFile(path.join(viewsPath, "presenter.html"));
});

// =============================
// ========== HELPERS ==========
// =============================

// FORMATETEXTE :
// --------------
// - prend une valeur et une longueur maximale
// - nettoie une chaîne de caractères en supprimant les espaces superflus
// - limite sa longueur

function formateTexte(value, max = 255) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

// FORMATEPSEUDO :
// ----------------
// - nettoie un nom d'utilisateur en supprimant les espaces superflus
// - limite sa longueur à 20 caractères
// - retourne null si le résultat est trop court

function formatePseudo(username) {
  const safe = formateTexte(username, 20);
  if (safe.length < 2) return null;
  return safe;
}

// NORMALISEPSEUDOPOURCOMPARAISON :
// ------------------------------
// - normalise un pseudo pour la comparaison
// - convertit en minuscules et supprime les espaces superflus

function normalisePseudoPourComparaison(username) {
  return String(username || "")
    .trim()
    .toLowerCase();
}

// PSEUDODEJAPRIS :
// --------------
// - vérifie si un pseudo est déjà pris par un autre joueur connecté
// - ignore le joueur avec excludedSocketId (utile pour les mises à jour de pseudo)

function pseudoDejaPris(username, excludedSocketId = null) {
  const wanted = normalisePseudoPourComparaison(username);

  return Object.entries(players).some(([socketId, player]) => {
    if (excludedSocketId && excludedSocketId === socketId) return false;
    return normalisePseudoPourComparaison(player.pseudo) === wanted;
  });
}

// REQUETE :
// -------
// - exécute une requête SQL avec des paramètres en utilisant une connexion du pool
// - libère la connexion après l'exécution

async function requete(sql, params = []) {
  const conn = await pool.getConnection();
  try {
    return await conn.query(sql, params);
  } finally {
    conn.release();
  }
}

// RECUPLISTETITRES :
// -----------------
// - récupère la liste des titres de la base de données
// - retourne une promesse qui résout avec un tableau de titres

async function recupListeTitres() {
  const rows = await requete(
    "SELECT idChanson, titre, interprete FROM chansons ORDER BY titre, interprete, idChanson",
  );
  return Array.isArray(rows) ? rows : [];
}

// RECUPTABLEAUJOUEURS :
// -------------------
// - retourne un tableau des joueurs connectés avec leurs id et pseudo
// - trie le tableau par ordre alphabétique de pseudo

function recupTableauJoueurs() {
  return Object.entries(players)
    .map(([id, player]) => ({
      id,
      pseudo: player.pseudo,
    }))
    .sort((a, b) => a.pseudo.localeCompare(b.pseudo));
}

// AJOUTDEMANDE :
// --------------
// - ajoute une demande de titre à la base de données

async function ajoutDemande(idChanson, pseudo) {
  await requete("INSERT INTO demandes (idChanson, pseudo) VALUES (?, ?)", [
    idChanson,
    pseudo,
  ]);
}

// RECUPLISTEDEMANDES :
// ------------------
// - récupère la liste des demandes de la base de données
// - retourne une promesse qui résout avec un tableau de demandes

async function recupListeDemandes() {
  const rows = await requete(`
SELECT
  dem.idDemande,
	dem.idChanson,
  chans.titre,
  chans.interprete,
  concat_ws(' ', chant.prenomChanteur, chant.nomChanteur) AS pseudo,
  dem.diffusee,
  dem.dateCrea
FROM
	demandes AS dem
    	INNER JOIN chanteurs chant	ON dem.idChanteur = chant.idChanteur
    	INNER JOIN chansons chans ON dem.idChanson = chans.idChanson
ORDER BY dem.dateCrea DESC
`);
  return Array.isArray(rows) ? rows : [];
}

// --------------------------------- ECHANGES CLIENTS/SERVEUR --------------------------------------

// ENVOIEAUXJOUEURS :
// ----------------
// - envoie un événement avec des données à tous les clients connectés dans l'espace de noms /player

function envoieAuxJoueurs(eventName, data) {
  ioPlayer.emit(eventName, data);
}

// ENVOIEAUPRESENTATEUR :
// ---------------------
// - envoie un événement avec des données à tous les clients connectés dans l'espace de noms /presenter

function envoieAuPresentateur(eventName, data) {
  ioPresenter.emit(eventName, data);
}

// ENVOIELISTEJOUEURS :
// ------------------
// - récupère le tableau des joueurs connectés et l'envoie à tous les clients dans les deux espaces de noms

function envoieListeJoueurs() {
  const playersArray = recupTableauJoueurs();
  envoieAuxJoueurs("players", playersArray);
  envoieAuPresentateur("players", playersArray);
}

// ENVOIELISTETITRES :
// -----------------
// - récupère la liste des titres et l'envoie à tous les clients dans les deux espaces de noms

function envoieListeTitres() {
  recupListeTitres()
    .then((titres) => {
      // console.log('Titres récupérés :', titres.length);
      // console.table(titres);
      envoieAuxJoueurs("titres", titres);
      envoieAuPresentateur("titres", titres);
    })
    .catch((err) => {
      console.error("Erreur lors de la récupération des titres :", err);
    });
}

// ENVOIETOAST :
// -------------
// - envoie un message de toast (notification) à tous les clients dans les deux espaces de noms
// - le message a un texte et un type (info, success, error)

function envoieToast(text, type = "info") {
  const toast = { text, type };
  envoieAuxJoueurs("toastMessage", toast);
  envoieAuPresentateur("toastMessage", toast);
}

// ENREGISTREDEMANDE :
// -----------------
// - enregistre une demande de titre dans la base de données et envoie un toast de confirmation

async function enregistreDemande(idChanson, pseudo) {
  try {
    await ajoutDemande(idChanson, pseudo);
    envoieToast(
      `Demande de titre enregistrée : ${pseudo} - ${idChanson}`,
      "success",
    );
  } catch (err) {
    console.error("Erreur lors de l'enregistrement de la demande :", err);
    envoieToast("Erreur lors de l'enregistrement de la demande", "error");
  }
}

//ENVOIELISTEDEMANDES :
//------------------
//- récupère la liste des demandes et l'envoie à tous les clients dans les deux espaces de noms
async function envoieListeDemandes() {
  const listeDemandes = await recupListeDemandes();
  // console.log('Demandes envoyées :', listeDemandes);
  envoieAuxJoueurs("demandes", listeDemandes);
  envoieAuPresentateur("demandes", listeDemandes);
}

// ===============================
// ========== SOCKET.IO ==========
// ===============================

// io.on('connection', (socket) => { ... }) => écoute la connexion de nouveaux clients dans l'espace de noms par défaut
// socket.on('disconnect', () => { ... }) => écoute la déconnexion d'un client

// ioPlayer.on('connection', (socket) => { ... }) => écoute la connexion de nouveaux clients dans l'espace de noms /player
// ioPresenter.on('connection', (socket) => { ... }) => écoute la connexion de nouveaux clients dans l'espace de noms /presenter

// io.to(socket.id).emit()  => envoie un message à un client spécifique
// socket.broadcast.emit()  => envoie un message à tous les clients sauf celui qui l'émet
// io.emit()                => envoie un message à tous les clients
// socket.emit()            => envoie un message au client qui l'émet
// io.of('/player').emit()  => envoie un message à tous les clients connectés dans l'espace de noms /player
// io.of('/presenter').emit() => envoie un message à tous les clients connectés dans l'espace de noms /presenter
// socket.on('event', (data)  => { ... }) => écoute un événement spécifique émis par un client

// io.sockets => retourne un tableau de tous les clients connectés dans l'espace de noms par défaut
// ioPlayer.sockets => retourne un tableau de tous les clients connectés dans l'espace de noms /player
// ioPresenter.sockets => retourne un tableau de tous les clients connectés dans l'espace de noms /presenter

// io.sockets.sockets => retourne un objet avec les clients connectés dans l'espace de noms par défaut, où les clés sont les socket.id
// ioPlayer.sockets.sockets => retourne un objet avec les clients connectés dans l'espace de noms /player, où les clés sont les socket.id
// ioPresenter.sockets.sockets => retourne un objet avec les clients connectés dans l'espace de noms /presenter, où les clés sont les socket.id
// io.sockets.sockets.has(socket.id) => vérifie si un client avec socket.id est connecté dans l'espace de noms par défaut
// ioPlayer.sockets.sockets.has(socket.id) => vérifie si un client avec socket.id est connecté dans l'espace de noms /player
// ioPresenter.sockets.sockets.has(socket.id) => vérifie si un client avec socket.id est connecté dans l'espace de noms /presenter

// =======================================
// ========== SOCKET.IO PLAYERS ==========
// =======================================

// ------------------------------------------------------ Connexion d'un nouveau joueur ------------------------------------------------------

ioPlayer.on("connection", (socket) => {
  console.log(`[Connexion] : ${socket.id}`);
  // console.log('Handshake : ', socket.handshake);

  pseudo = `Joueur-${socket.id.slice(0, 4)}`;

  players[socket.id] = {
    pseudo: pseudo,
  };

  // --------------------------------------------------- Envoie un message de bienvenue au nouveau joueur avec son pseudo par défaut

  socket.emit("welcome", {
    pseudo: pseudo,
  });

  envoieListeJoueurs();
  envoieListeTitres();
  envoieListeDemandes();

  // ------------------------------------------------------ Événements reçus du joueur ------------------------------------------------------

  // ----- Lorsqu'un joueur définit ou modifie son pseudo

  socket.on("setUsername", ({ pseudo }) => {
    if (players[socket.id]) {
      players[socket.id].pseudo = pseudo;
    }
    envoieListeJoueurs();
  });

  // ------------------------------------------------------ Déconnexion du joueur ------------------------------------------------------

  socket.on("disconnect", () => {
    console.log(`[Déconnexion] : ${socket.id}`);
    if (players[socket.id]) {
      delete players[socket.id];
    }
    envoieListeJoueurs();
  });

  // ------------------------------------------------------ Demande de titre ------------------------------------------------------
  socket.on("demandeTitre", async ({ idChanson, pseudo }) => {
    await enregistreDemande(idChanson, pseudo);

    envoieListeDemandes();
  });
});

// ==========================================
// ========== SOCKET.IO PRESENTERS ==========
// ==========================================

// ------------------------------------------------------ Connexion de l'animateur ------------------------------------------------------

ioPresenter.on("connection", (socket) => {
  console.log(`[Connexion] : ${socket.id}`);
  // console.log('Handshake : ', socket.handshake);

  // ------------------------------------------------------ Déconnexion de l'animateur ------------------------------------------------------

  socket.on("disconnect", () => {
    console.log(`[Déconnexion] : ${socket.id}`);
  });
});

server.listen(PORT, () => {
  console.log(`[Server] : ${PORT}`);
});
