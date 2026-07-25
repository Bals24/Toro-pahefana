// ÉTAPE 4 — Fusion des fiches scrapées dans data/fiches.json
//
// À lancer APRÈS avoir relu manuellement data/fiches_scraped.json 
// et corrigé les "null" ou "champs_manquants" importants.
//
// Usage : node merge.js

const fs = require('fs');
const path = require('path');

const MAIN_FILE = path.join('..', 'data', 'fiches.json');
const SCRAPED_FILE = path.join('..', 'data', 'fiches_scraped.json');

function merge() {
  // 1. Lecture sécurisée des fichiers
  if (!fs.existsSync(MAIN_FILE)) {
    console.error('❌ Fichier principal fiches.json introuvable.');
    process.exit(1);
  }
  const main = JSON.parse(fs.readFileSync(MAIN_FILE, 'utf-8'));

  if (!fs.existsSync(SCRAPED_FILE)) {
    console.warn('⚠ Fichier fiches_scraped.json introuvable. Fusion annulée, conservation des données manuelles.');
    return;
  }
  const scraped = JSON.parse(fs.readFileSync(SCRAPED_FILE, 'utf-8'));

  const byId = new Map(main.map((f) => [f.id, f]));
  let added = 0;
  let skipped = 0;

  for (const fiche of scraped) {
    if (byId.has(fiche.id)) {
      skipped++; 
      continue;
    }

    // 2. NORMALISATION DE SÉCURITÉ (Crucial pour le frontend)
    // On s'assure que les tableaux ne sont jamais "null", sinon le frontend plantera avec .map() ou .length
    const safeFiche = {
      ...fiche,
      pieces_requises: Array.isArray(fiche.pieces_requises) ? fiche.pieces_requises : [],
      champs_manquants: Array.isArray(fiche.champs_manquants) ? fiche.champs_manquants : [],
      verifie: fiche.verifie !== undefined ? fiche.verifie : false // Défaut à false par sécurité
    };

    byId.set(fiche.id, safeFiche);
    added++;
  }

  // 3. TRI POUR LA LISIBILITÉ (Trier par catégorie, puis par titre)
  // Cela rend le fichier fiches.json final beaucoup plus facile à relire pour toi ou les juges
  const merged = Array.from(byId.values()).sort((a, b) => {
    if (a.categorie === b.categorie) {
      return a.titre.localeCompare(b.titre);
    }
    return (a.categorie || '').localeCompare(b.categorie || '');
  });

  // 4. Sauvegarde
  fs.writeFileSync(MAIN_FILE, JSON.stringify(merged, null, 2));

  console.log('\n' + '='.repeat(50));
  console.log('🎉 FUSION TERMINÉE');
  console.log(`✔ ${added} nouvelles fiches ajoutées.`);
  console.log(`↷ ${skipped} fiches ignorées (doublons avec version manuelle).`);
  console.log(`📊 Total dans fiches.json : ${merged.length} fiches.`);
  console.log('='.repeat(50));
  console.log('\n🚀 Prochaine étape : cd ../backend && npm run seed');
}

merge();