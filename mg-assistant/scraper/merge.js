// ÉTAPE 4 — Fusion des fiches scrapées dans data/fiches.json
//
// À lancer APRÈS avoir relu manuellement data/fiches_scraped.json 
// et corrigé les "null" ou "champs_manquants" importants.
//
// Usage : node merge.js

const fs = require('fs');
const path = require('path');

const MAIN_FILE = path.join(__dirname, '..', 'data', 'fiches.json');
const SCRAPED_FILE = path.join(__dirname, '..', 'data', 'fiches_scraped.json');

/**
 * Vérifie et nettoie une fiche pour éviter les erreurs frontend
 * - Convertit les null en valeurs par défaut
 * - S'assure que les tableaux sont toujours des tableaux
 * - Nettoie les URLs
 */
function sanitizeFiche(fiche) {
  // Champs obligatoires avec valeurs par défaut
  const sanitized = {
    id: fiche.id || `temp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    titre: fiche.titre || 'Sans titre',
    categorie: fiche.categorie || 'Administratif',
    type_dossier: fiche.type_dossier || 'Démarche',
    contenu: fiche.contenu || '',
    resume: fiche.resume || '',
    source: fiche.source || 'Torolalana',
    source_url: fiche.source_url || '',
    verifie: fiche.verifie === true, // Force à boolean
    created_at: fiche.created_at || new Date().toISOString(),
  };

  // ✅ NORMALISATION CRITIQUE : Les tableaux doivent TOUJOURS être des tableaux
  // Sinon le frontend plante avec .map() ou .length
  sanitized.pieces_requises = Array.isArray(fiche.pieces_requises) 
    ? fiche.pieces_requises.filter(p => p && p.trim()) // Supprime les entrées vides
    : [];

  sanitized.champs_manquants = Array.isArray(fiche.champs_manquants) 
    ? fiche.champs_manquants.filter(c => c && c.trim())
    : [];

  sanitized.etapes = Array.isArray(fiche.etapes) 
    ? fiche.etapes.filter(e => e && e.trim())
    : [];

  sanitized.documents = Array.isArray(fiche.documents) 
    ? fiche.documents.filter(d => d && d.trim())
    : [];

  // ✅ Nettoyage des URLs
  if (sanitized.source_url) {
    // Supprime les espaces et les caractères invisibles
    sanitized.source_url = sanitized.source_url.trim();
  }

  return sanitized;
}

function merge() {
  console.log('\n' + '='.repeat(60));
  console.log('🔄 FUSION DES FICHES');
  console.log('='.repeat(60));

  // 1. Vérification du fichier principal
  if (!fs.existsSync(MAIN_FILE)) {
    console.error('❌ Fichier principal introuvable :', MAIN_FILE);
    console.log('💡 Créez d\'abord un fichier data/fiches.json vide avec []');
    process.exit(1);
  }

  // 2. Lecture du fichier principal
  let main = [];
  try {
    const mainContent = fs.readFileSync(MAIN_FILE, 'utf-8');
    main = JSON.parse(mainContent);
    if (!Array.isArray(main)) {
      console.error('❌ Le fichier principal doit contenir un tableau');
      process.exit(1);
    }
    console.log(`📚 Fichier principal : ${main.length} fiches existantes`);
  } catch (error) {
    console.error('❌ Erreur de lecture du fichier principal :', error.message);
    process.exit(1);
  }

  // 3. Vérification du fichier scrapé
  if (!fs.existsSync(SCRAPED_FILE)) {
    console.warn('⚠️ Fichier fiches_scraped.json introuvable.');
    console.log('💡 Exécutez d\'abord : node scraper/extract.js puis node scraper/structure.js');
    console.log('🔄 Fusion annulée, conservation des données manuelles.');
    return;
  }

  // 4. Lecture du fichier scrapé
  let scraped = [];
  try {
    const scrapedContent = fs.readFileSync(SCRAPED_FILE, 'utf-8');
    scraped = JSON.parse(scrapedContent);
    if (!Array.isArray(scraped)) {
      console.error('❌ Le fichier scrapé doit contenir un tableau');
      process.exit(1);
    }
    console.log(`📚 Fichier scrapé : ${scraped.length} nouvelles fiches à fusionner`);
  } catch (error) {
    console.error('❌ Erreur de lecture du fichier scrapé :', error.message);
    process.exit(1);
  }

  // 5. Création des maps pour la déduplication
  const byId = new Map(main.map((f) => [f.id, f]));
  const byUrl = new Map();
  
  // Indexer les URLs existantes (seulement celles qui ont une source_url)
  main.forEach((f) => {
    if (f.source_url && f.source_url.trim()) {
      byUrl.set(f.source_url.trim(), f.id);
    }
  });

  let added = 0;
  let skippedById = 0;
  let skippedByUrl = 0;
  let skippedInvalid = 0;

  console.log('\n🔍 Analyse des nouvelles fiches...');

  // 6. Fusion avec déduplication
  for (const fiche of scraped) {
    // Vérification des champs obligatoires
    if (!fiche.id) {
      console.warn(`⚠️ Fiche ignorée (pas d'id) : ${fiche.titre || 'sans titre'}`);
      skippedInvalid++;
      continue;
    }

    // Nettoyer et normaliser la fiche
    const safeFiche = sanitizeFiche(fiche);

    // Vérifier les doublons par ID
    if (byId.has(safeFiche.id)) {
      skippedById++;
      continue;
    }

    // Vérifier les doublons par URL
    if (safeFiche.source_url && byUrl.has(safeFiche.source_url)) {
      console.warn(`⚠️ Fiche ignorée (URL existante) : ${safeFiche.titre}`);
      skippedByUrl++;
      continue;
    }

    // Ajouter la nouvelle fiche
    byId.set(safeFiche.id, safeFiche);
    if (safeFiche.source_url) {
      byUrl.set(safeFiche.source_url, safeFiche.id);
    }
    added++;
    console.log(`➕ Ajout : ${safeFiche.titre}`);
  }

  // 7. TRI pour la lisibilité
  console.log('\n📊 Tri des fiches...');
  
  const merged = Array.from(byId.values()).sort((a, b) => {
    // D'abord par catégorie
    const catA = a.categorie || 'ZZZ';
    const catB = b.categorie || 'ZZZ';
    if (catA !== catB) {
      return catA.localeCompare(catB);
    }
    // Puis par type_dossier
    const typeA = a.type_dossier || 'ZZZ';
    const typeB = b.type_dossier || 'ZZZ';
    if (typeA !== typeB) {
      return typeA.localeCompare(typeB);
    }
    // Enfin par titre
    return (a.titre || 'ZZZ').localeCompare(b.titre || 'ZZZ');
  });

  // 8. Sauvegarde
  try {
    fs.writeFileSync(MAIN_FILE, JSON.stringify(merged, null, 2));
    console.log('✅ Fichier sauvegardé :', MAIN_FILE);
  } catch (error) {
    console.error('❌ Erreur de sauvegarde :', error.message);
    process.exit(1);
  }

  // 9. Rapport final
  console.log('\n' + '='.repeat(60));
  console.log('🎉 FUSION TERMINÉE');
  console.log('='.repeat(60));
  console.log(`📊 Statistiques :`);
  console.log(`   ✔ ${added} nouvelles fiches ajoutées`);
  console.log(`   ↷ ${skippedById} ignorées (doublons par ID)`);
  console.log(`   ↷ ${skippedByUrl} ignorées (doublons par URL)`);
  console.log(`   ⚠ ${skippedInvalid} ignorées (fiches invalides)`);
  console.log(`   📚 Total dans fiches.json : ${merged.length} fiches`);
  console.log(`   🏷️  ${byUrl.size} URLs uniques`);
  console.log('='.repeat(60));
  
  // 10. Conseils pour la suite
  console.log('\n🚀 Prochaine étape :');
  console.log('   cd ../backend');
  console.log('   npm run seed');
  console.log('\n💡 Vérifiez manuellement les fiches ajoutées pour :');
  console.log('   - Les champs "verifie" (true = source officielle)');
  console.log('   - Les tableaux pieces_requises (ne doivent pas être vides)');
  console.log('   - Les URLs (doivent être valides)');
  console.log('='.repeat(60) + '\n');
}

// Exécution
merge();