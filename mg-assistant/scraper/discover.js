// ÉTAPE 1 — Découverte des URLs de démarches sur torolalana.gov.mg
//
// Le site est en Gatsby (rendu React côté client) : un simple fetch ne suffit pas,
// il faut un navigateur headless pour laisser le JS s'exécuter avant de lire le DOM.
//
// Usage : node discover.js
// Sortie : urls.json (liste des URLs de démarches trouvées)

const puppeteer = require('puppeteer');
const fs = require('fs');

const BASE = 'https://torolalana.gov.mg';
const START_URL = `${BASE}/fr/services/`;
const OUTPUT = 'urls.json';

// Pause polie entre requêtes pour ne pas surcharger le serveur public
const DELAY_MS = 1200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function discover() {
  console.log('Rappel : ce script interroge un site gouvernemental public.');
  console.log('Respectez le rythme et optimise le chargement (blocage images/fonts).\n');

  // Lancement du navigateur avec des options de stabilité
  const browser = await puppeteer.launch({
    headless: true, // 'true' est plus stable que 'new' dans les versions récentes
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled' // Aide à éviter les blocages basiques
    ]
  });
  
  const page = await browser.newPage();
  
  // User-Agent standard de Chrome pour éviter d'être bloqué comme un bot évident
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  );

  // 🚀 OPTIMISATION : Bloquer le chargement des images, fonts et styles pour aller 3x plus vite
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const resourceType = request.resourceType();
    if (['image', 'stylesheet', 'font', 'media'].includes(resourceType)) {
      request.abort();
    } else {
      request.continue();
    }
  });

  const foundUrls = new Set();
  const toVisit = [START_URL];
  const visited = new Set();

  while (toVisit.length > 0) {
    const url = toVisit.shift();
    if (visited.has(url)) continue;
    visited.add(url);

    console.log(`Visite : ${url}`);

    // 🔄 SYSTÈME DE RETRY : Essayer jusqu'à 3 fois en cas de timeout
    let success = false;
    let attempts = 0;
    const maxAttempts = 3;

    while (!success && attempts < maxAttempts) {
      try {
        attempts++;
        await page.goto(url, { 
          waitUntil: 'domcontentloaded', // ⚠️ CHANGEMENT CLÉ : beaucoup plus fiable que networkidle2
          timeout: 60000 // 60 secondes au lieu de 30
        });
        
        // Petit délai pour laisser le React/Gatsby "s'hydrater" et afficher les liens
        await sleep(1500); 
        success = true;
      } catch (err) {
        console.warn(`  ⚠ Tentative ${attempts}/${maxAttempts} échouée : ${err.message}`);
        if (attempts < maxAttempts) {
          console.log(`  ⏳ Nouvelle tentative dans 3 secondes...`);
          await sleep(3000);
        }
      }
    }

    if (!success) {
      console.error(`  ❌ Échec définitif sur ${url}. Passage à l'URL suivante.`);
      continue; // On passe à la suite sans faire planter le script
    }

    // Récupère tous les liens de la page
    const links = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('a[href]')).map((a) => {
        // Utilise l'API URL du navigateur pour résoudre correctement les liens relatifs et absolus
        return new URL(a.getAttribute('href'), window.location.href).href;
      });
    });

    for (let href of links) {
      if (!href || !href.startsWith(BASE)) continue;

      // Nettoyage de l'URL (retrait des # et des paramètres de tri inutiles pour la déduplication)
      const cleanHref = href.split('#')[0]; 

      // 1. Pages de démarche individuelles (on exclut la page racine /fr/services/)
      if (cleanHref.includes('/fr/services/') && !cleanHref.endsWith('/fr/services/')) {
        // On garde l'URL avec ses paramètres de catégorie si elle en a, pour être précis
        foundUrls.add(cleanHref);
      }

      // 2. Pages de catégorie ou de pagination à explorer (si elles ne sont pas déjà visitées)
      if ((href.includes('?category=') || href.includes('?page=')) && !visited.has(cleanHref)) {
        // Évite d'ajouter des doublons dans la file d'attente
        if (!toVisit.includes(cleanHref)) {
          toVisit.push(cleanHref);
        }
      }
    }

    await sleep(DELAY_MS);
  }

  await browser.close();

  // Tri et sauvegarde
  const urls = Array.from(foundUrls).sort();
  fs.writeFileSync(OUTPUT, JSON.stringify(urls, null, 2));
  console.log(`\n✔ ${urls.length} URLs de démarches trouvées → ${OUTPUT}`);
}

discover().catch((err) => {
  console.error('Erreur fatale :', err);
  process.exit(1);
});