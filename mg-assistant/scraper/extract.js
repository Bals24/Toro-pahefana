// ÉTAPE 2 — Extraction du texte brut de chaque page de démarche
//
// Usage : node extract.js
// Entrée : urls.json (généré par discover.js)
// Sortie : raw/<slug>.json (un fichier par démarche, contenant le texte brut + métadonnées)

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const URLS_FILE = 'urls.json';
const RAW_DIR = 'raw';
const DELAY_MS = 1200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ✅ CORRECTION 1 : Nettoyer l'URL pour avoir un nom de fichier 100% valide sous Windows
function slugFromUrl(url) {
  // 1. Enlever tout ce qu'il y a après le '?' (ex: ?category=sante)
  const cleanUrl = url.split('?')[0];
  // 2. Récupérer le dernier segment de l'URL
  let slug = cleanUrl.replace(/\/$/, '').split('/').pop();
  // 3. Sécurité ultime : remplacer tout caractère non-alphanumérique (sauf tiret) par un tiret
  slug = slug.replace(/[^a-z0-9\-]/gi, '-');
  return slug;
}

async function extract() {
  if (!fs.existsSync(URLS_FILE)) {
    console.error(`${URLS_FILE} introuvable — lancez d'abord "node discover.js"`);
    process.exit(1);
  }
  
  // Création du dossier raw s'il n'existe pas
  fs.mkdirSync(RAW_DIR, { recursive: true });

  const urls = JSON.parse(fs.readFileSync(URLS_FILE, 'utf-8'));
  console.log(`${urls.length} pages à extraire.\n`);

  // ✅ CORRECTION 2 : Lancement plus stable (headless: true + args de sécurité)
  const browser = await puppeteer.launch({
    headless: true, 
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();

  // ✅ CORRECTION 3 : User-Agent réaliste pour éviter les blocages bot
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  );

  // ✅ CORRECTION 4 : Bloquer les ressources lourdes pour accélérer le chargement x3
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (['image', 'stylesheet', 'font', 'media'].includes(request.resourceType())) {
      request.abort();
    } else {
      request.continue();
    }
  });

  let done = 0;
  for (const url of urls) {
    const slug = slugFromUrl(url);
    const outPath = path.join(RAW_DIR, `${slug}.json`);

    if (fs.existsSync(outPath)) {
      console.log(`↷ Déjà extrait, on passe : ${slug}`);
      done++;
      continue;
    }

    try {
      // ✅ CORRECTION 5 : Navigation robuste (domcontentloaded + 60s timeout)
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await sleep(1000); // Laisser le temps au React/Gatsby de "s'hydrater"

      const extracted = await page.evaluate((currentUrl) => {
        const title = document.querySelector('h1')?.innerText?.trim() || 'Titre inconnu';
        
        // Cible le contenu principal, avec fallbacks
        const main = document.querySelector('main') || document.querySelector('article') || document.body;
        // Nettoyage basique : enlever les sauts de ligne multiples pour un texte plus propre
        const raw_text = main.innerText.replace(/\n\s*\n/g, '\n').trim();

        // Astuce fiable : extraire la catégorie directement de l'URL, avec fallback sur le DOM
        const urlParams = new URL(currentUrl).searchParams;
        const category = urlParams.get('category') || 
                         document.querySelector('[class*="category"], [class*="breadcrumb"]')?.innerText?.trim() || 
                         'général';

        return { title, raw_text, category };
      }, url);

      fs.writeFileSync(
        outPath,
        JSON.stringify({
          slug,
          url,
          title: extracted.title,
          category: extracted.category,
          raw_text: extracted.raw_text,
          scraped_at: new Date().toISOString()
        }, null, 2)
      );
      console.log(`✔ Extrait : ${slug}`);
    } catch (err) {
      console.warn(`⚠ Échec sur ${url} : ${err.message}`);
    }

    done++;
    if (done % 10 === 0) console.log(`--- ${done}/${urls.length} ---`);
    await sleep(DELAY_MS);
  }

  await browser.close();
  console.log(`\n🎉 Terminé. Fichiers bruts dans ./${RAW_DIR}/`);
}

extract().catch((err) => {
  console.error('Erreur fatale :', err);
  process.exit(1);
});