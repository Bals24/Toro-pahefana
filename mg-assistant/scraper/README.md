# Scraper Torolalana — mode d'emploi

Scraper en 4 étapes pour récupérer un maximum de démarches administratives depuis
[torolalana.gov.mg](https://torolalana.gov.mg), le portail officiel du gouvernement malgache.

## Pourquoi 4 étapes séparées (pas un seul script) ?

- **Reprise sur erreur** : si le scraping plante à la page 150/300, vous ne relancez pas tout depuis le début
- **Contrôle qualité** : vous pouvez inspecter `raw/` avant de payer des appels Gemma pour la structuration
- **Relecture humaine obligatoire** : l'étape 4 (fusion) est volontairement manuelle, pas automatique

## Prérequis

```bash
cd scraper
npm install
```

Une clé Google AI Studio est nécessaire pour l'étape 3 (structuration) :
```bash
export GOOGLE_AI_API_KEY=votre_clé
```

## Utilisation

### Étape 1 — Découvrir toutes les URLs de démarches

```bash
node discover.js
```
→ Produit `urls.json`. Explore `/fr/services/` et les pages de catégorie pour lister
toutes les démarches disponibles sur le site. Prend quelques minutes (pause de 1,2s
entre chaque requête, volontaire, pour ne pas surcharger un serveur public).

### Étape 2 — Extraire le texte de chaque page

```bash
node extract.js
```
→ Produit un fichier par démarche dans `raw/` (texte brut + titre + URL source).
Peut être relancé sans tout refaire : les pages déjà extraites sont sautées.

### Étape 3 — Structurer en fiches JSON (via Gemma)

```bash
node structure.js
```
→ Produit `../data/fiches_scraped.json`. Gemma transforme chaque texte brut en fiche
structurée (mêmes champs que `data/fiches.json`), avec l'interdiction stricte d'inventer
une information absente du texte source. Chaque fiche a `"verifie": false` par défaut.

### Étape 4 — Relecture humaine, PUIS fusion

**Avant de lancer cette étape, ouvrez `../data/fiches_scraped.json` et relisez au moins
les fiches marquées avec un champ `"note"` (informations manquantes signalées par Gemma).**
Corrigez ou complétez à la main si vous avez l'information depuis une autre source fiable.

```bash
node merge.js
```
→ Fusionne les fiches scrapées dans `../data/fiches.json`, sans écraser les fiches déjà
présentes manuellement. Puis rechargez la base :

```bash
cd ../backend
npm run seed
```

## Points d'attention importants

- **Ne sautez pas la relecture humaine.** Le scraping automatique peut mal découper un
  texte ambigu (ex. confondre le coût d'une étape intermédiaire avec le coût total).
  Le garde-fou anti-hallucination du backend traite déjà les fiches `verifie: false`
  avec prudence, mais une relecture reste la meilleure protection.
- **Site public, usage raisonnable.** Le délai de 1,2s entre requêtes est volontaire.
  Ne le réduisez pas en usage réel — l'objectif est de récupérer les données une fois,
  pas de taper le site en continu.
- **Les sélecteurs CSS dans `extract.js` sont génériques** (`<main>`, classes contenant
  "category"/"breadcrumb"). Si l'extraction produit des résultats vides ou incomplets,
  inspectez le DOM réel d'une page avec les DevTools du navigateur et ajustez les
  sélecteurs dans `extract.js` en conséquence.
- **Relancer seulement une partie** : pour ré-extraire une page précise, supprimez son
  fichier dans `raw/` puis relancez `node extract.js` — seules les pages manquantes
  seront retraitées.
