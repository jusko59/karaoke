const socket = io("/player");

// ===============
// ÉLÉMENTS DU DOM
// ===============

const username = document.getElementById("username");
const btnSetUsername = document.getElementById("btnSetUsername");
const playersList = document.getElementById("playersList");
const titresListe = document.getElementById("titresListe");
const titreAffiche = document.getElementById("TitreAffiche");
const pseudoAffiche = document.getElementById("pseudoAffiche");
const idChansonHidden = document.getElementById("idChansonHidden");
const pseudoHidden = document.getElementById("pseudoHidden");
const btnDemande = document.getElementById("btnDemande");
const demandesListe = document.getElementById("demandesListe");

let monPseudo = "";

pseudoAffiche.innerHTML = `<span class="texte-alert p-2 m-2 rounded-3" style="color: white; background-color: red; border-radius: 5px;">Pseudo manquant !</span>`;
titreAffiche.innerHTML = `<span class="texte-alert p-2 m-2 rounded-3" style="color: white; background-color: red; border-radius: 5px;">Titre manquant !</span>`;

// =========
// FONCTIONS
// =========

// Fonction pour échapper les caractères spéciaux dans une chaîne de caractères

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Fonction pour envoyer le pseudo au serveur

function setUsername() {
  const pseudo = username.value.trim();
  if (!pseudo) {
    alert("Veuillez entrer un pseudo valide.");
    return;
  }

  if (pseudoHidden.value === monPseudo) {
    pseudoAffiche.innerHTML = pseudo;
    pseudoHidden.value = pseudo;
  }
  monPseudo = pseudo;
  // Envoie le pseudo au serveur
  socket.emit("setUsername", { pseudo });
}

// =============================
// ECOUTE DES ÉVÉNEMENTS DU DOM
// =============================

// Clic sur le bouton pour définir le pseudo

btnSetUsername.addEventListener("click", setUsername);

// Appui sur la touche "Entrée" dans le champ de saisie du pseudo

username.addEventListener("keypress", (event) => {
  if (event.key === "Enter") {
    setUsername();
  }
});

// Clic sur le bouton pour faire une demande de titre

btnDemande.addEventListener("click", () => {
  const pseudo = pseudoHidden.value;
  if (!pseudo) {
    pseudoAffiche.innerHTML = `<span class="texte-alert p-2 mb-2 rounded-3" style="color: white; background-color: red; border-radius: 5px;">Pseudo manquant !</span>`;
    return;
  }
  if (!idChansonHidden.value || idChansonHidden.value === "0") {
    titreAffiche.innerHTML = `<span class="texte-alert p-2 mb-2" style="color: white; background-color: red; border-radius: 5px;">Titre manquant !</span>`;
    return;
  }

  if (
    pseudo &&
    pseudo !== "" &&
    idChansonHidden.value &&
    idChansonHidden.value !== "0"
  ) {
    pseudoAffiche.classList.remove("texte-alert");
    titreAffiche.classList.remove("texte-alert");
  }

  // Envoie la demande de titre au serveur
  socket.emit("demandeTitre", { pseudo, idChanson: idChansonHidden.value });
});

// ================================
// ÉCOUTE DES ÉVÉNEMENTS DU SERVEUR
// ================================

// Réception du pseudo attribué par le serveur

socket.on("welcome", (data) => {
  const pseudo = data.pseudo;
  monPseudo = pseudo;
  username.value = pseudo;
});

// ===================================== Réception de la liste des joueurs connectés

socket.on(`players`, (players) => {
  playersList.innerHTML = "";

  // ------------------------------------------ Affiche les pseudos des participants dans une table

  const nbPlayers = players.length;

  const pseudoTable = document.createElement("table");
  pseudoTable.classList.add("table", "table-hover", "align-middle");

  players.forEach((player) => {
    const pseudoRow = document.createElement("tr");
    pseudoRow.classList.add("pseudo-select");
    pseudoRow.dataset.lib = player.pseudo; // Stocke le pseudo du joueur dans un attribut data-lib de la ligne

    // chechbox
    const checkboxCell = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.classList.add("form-check-input");
    checkboxCell.appendChild(checkbox);
    // Masque la cellule de la checkbox
    // Elle sera tout de même cochée lorsque la ligne sera sélectionnée
    checkboxCell.style.visibility = "hidden";
    pseudoRow.appendChild(checkboxCell);

    const pseudoCell = document.createElement("td");
    pseudoCell.textContent = escapeHtml(player.pseudo);
    pseudoRow.appendChild(pseudoCell);

    pseudoTable.appendChild(pseudoRow);
  });

  playersList.appendChild(pseudoTable);

  // ------------------------------------------ Gère la sélection d'une ligne

  document.querySelectorAll(".pseudo-select").forEach((row) => {
    row.addEventListener("click", function () {
      // Récupère la checkbox de la ligne cliquée et son état
      const checkbox = this.querySelector('input[type="checkbox"]');
      const isChecked = checkbox.checked;

      // 🔴 1. Tout décocher
      document.querySelectorAll(".pseudo-select").forEach((r) => {
        r.classList.remove("selected");
        r.querySelector('input[type="checkbox"]').checked = false;
      });

      // 🟢 2. Cocher la ligne cliquée
      // Si la ligne n'était pas déjà cochée, on la coche

      if (isChecked) {
        pseudoHidden.value = ""; // Réinitialise le champ caché du pseudo sélectionné
        pseudoAffiche.innerHTML = `<span class="texte-alert p-2 mb-2 rounded-3" style="color: white; background-color: red; border-radius: 5px;">Pseudo manquant !</span>`;

        // console.log("Aucune ligne sélectionnée");
      } else {
        pseudoAffiche.classList.remove("texte-alert");
        checkbox.checked = true;
        this.classList.add("selected");
        // Affiche le pseudo sélectionné
        pseudoAffiche.innerHTML = this.cells[1].textContent;
        // Stocke le pseudo sélectionné dans le champ caché
        pseudoHidden.value = this.dataset.lib;
      }
    });
  });
});

// ========================================== Réception de la liste des titres disponibles

socket.on("titres", (titres) => {
  titresListe.innerHTML = "";

  // ------------------------------------------ Affiche les titres dans une table

  const nbTitres = titres.length;

  const table = document.createElement("table");

  table.classList.add("table", "table-hover", "align-middle");

  const headerRow = document.createElement("tr");
  const checkHeader = document.createElement("th");
  checkHeader.textContent = "Sélect";
  checkHeader.style.visibility = "hidden"; // Masque l'en-tête de la colonne des cases à cocher

  const idHeader = document.createElement("th");
  idHeader.textContent = "N°";

  const titreHeader = document.createElement("th");
  titreHeader.textContent = "Titre";

  const interpreteHeader = document.createElement("th");
  interpreteHeader.textContent = "Interprète";

  headerRow.appendChild(checkHeader);
  headerRow.appendChild(idHeader);
  headerRow.appendChild(titreHeader);
  headerRow.appendChild(interpreteHeader);
  table.appendChild(headerRow);

  // ---------- Pour chaque titre...

  titres.forEach((titre) => {
    // Crée une ligne pour chaque titre
    const row = document.createElement("tr");
    row.classList.add("titre-select");

    // Stocke l'id du titre dans un attribut data-id de la ligne
    row.dataset.idChanson = titre.idChanson;

    // chechbox
    const checkboxCell = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.classList.add("form-check-input");
    checkboxCell.appendChild(checkbox);
    // Masque la cellule de la checkbox
    // Elle sera tout de même cochée lorsque la ligne sera sélectionnée
    checkboxCell.style.visibility = "hidden";

    // cellule pour l'id du titre (pour le debug)
    const idCell = document.createElement("td");
    idCell.textContent = titre.idChanson;

    // cellule pour le titre
    const titreCell = document.createElement("td");
    titreCell.textContent = titre.titre;

    // cellule pour l'interprète
    const interpreteCell = document.createElement("td");
    interpreteCell.textContent = titre.interprete;

    // Ajoute les cellules à la ligne
    row.appendChild(checkboxCell);
    row.appendChild(idCell);
    row.appendChild(titreCell);
    row.appendChild(interpreteCell);
    // Ajoute la ligne à la table
    table.appendChild(row);
  });

  // ---------- Fin de la boucle sur les titres

  // Ajoute la table à la card titresListe
  titresListe.appendChild(table);

  // ------------------------------------------ Gère la sélection d'une ligne

  document.querySelectorAll(".titre-select").forEach((row) => {
    row.addEventListener("click", function () {
      // Récupère la checkbox de la ligne cliquée et son état
      const checkbox = this.querySelector('input[type="checkbox"]');
      const isChecked = checkbox.checked;

      // 🔴 1. Tout décocher
      document.querySelectorAll(".titre-select").forEach((r) => {
        r.classList.remove("selected");
        r.querySelector('input[type="checkbox"]').checked = false;
      });

      // 🟢 2. Cocher la ligne cliquée
      // Si la ligne n'était pas déjà cochée, on la coche

      if (isChecked) {
        titreAffiche.innerHTML = `<span class="texte-alert p-2 mb-2" style="color: white; background-color: red; border-radius: 5px;">Titre manquant !</span>`;
        idChansonHidden.value = 0; // Réinitialise le champ caché de l'id de la chanson sélectionnée
        console.log("Aucune ligne sélectionnée");
      } else {
        checkbox.checked = true;
        this.classList.add("selected");
        // Affiche le titre et l'interprète sélectionné
        titreAffiche.innerHTML =
          this.cells[2].textContent + `<br>(${this.cells[3].textContent})`;
        // Stocke l'id de la chanson sélectionnée dans le champ caché
        idChansonHidden.value = this.dataset.idChanson;
      }
    });
  });
});

// Réception de la liste des demandes de titres

socket.on("demandes", (demandes) => {
  console.log("Demandes reçues du serveur :", demandes);

  demandesListe.innerHTML = "";

  // ------------------------------------------ Affiche les titres dans une table

  const nbDemandes = demandes.length;

  const table = document.createElement("table");

  table.classList.add("table", "table-hover", "align-middle");

  const headerRow = document.createElement("tr");

  const checkHeader = document.createElement("th");
  checkHeader.textContent = "Sélect";
  checkHeader.style.visibility = "hidden"; // Masque l'en-tête de la colonne des cases à cocher

  const idHeader = document.createElement("th");
  idHeader.textContent = "N°";

  const titreHeader = document.createElement("th");
  titreHeader.textContent = "Titre";

  const interpreteHeader = document.createElement("th");
  interpreteHeader.textContent = "Interprète";

  const playerHeader = document.createElement("th");
  playerHeader.textContent = "Player";

  headerRow.appendChild(checkHeader);
  headerRow.appendChild(idHeader);
  headerRow.appendChild(titreHeader);
  headerRow.appendChild(interpreteHeader);
  headerRow.appendChild(playerHeader);
  table.appendChild(headerRow);

  // ---------- Pour chaque demande...

  demandes.forEach((demande) => {
    // Crée une ligne pour chaque demande
    const row = document.createElement("tr");
    row.classList.add("titre-select");

    // chechbox
    const checkboxCell = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.classList.add("form-check-input");
    checkboxCell.appendChild(checkbox);
    // Masque la cellule de la checkbox
    // Elle sera tout de même cochée lorsque la ligne sera sélectionnée
    checkboxCell.style.visibility = "hidden";

    // cellule pour l'id du titre (pour le debug)
    const idCell = document.createElement("td");
    idCell.textContent = demande.idDemande;

    const titreCell = document.createElement("td");
    titreCell.textContent = demande.titre;

    const interpreteCell = document.createElement("td");
    interpreteCell.textContent = demande.interprete;

    const playerCell = document.createElement("td");
    playerCell.textContent = demande.pseudo;

    row.appendChild(checkboxCell);
    row.appendChild(idCell);
    row.appendChild(titreCell);
    row.appendChild(interpreteCell);
    row.appendChild(playerCell);

    table.appendChild(row);
  });

  demandesListe.appendChild(table);
});

// Réception d'un message de déconnexion

socket.on("disconnect", () => {
  console.log("Déconnecté du serveur");
});
