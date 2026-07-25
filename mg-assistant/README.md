# Assistant Démarches — Build with Gemma Hackathon

Assistant qui aide à comprendre un document administratif malgache (photo → explication simple)
ou à savoir comment obtenir une démarche (sélection → checklist claire), en français simple + malgache.

**Catégorie hackathon** : Accessibilité (principale) · Communauté (secondaire)

## Stack

- Frontend : Next.js
- Backend : Node.js / Express
- Base de données : PostgreSQL + pgvector
- IA : Gemma via Google AI Studio (vision + génération + embeddings)

## Architecture

```
Next.js (frontend, 2 modes)
   ↓
Node/Express (backend)
   ↓ RAG (retrieval.js) ──→ PostgreSQL + pgvector (fiches vérifiées)
   ↓ génération (gemmaClient.js) ──→ Gemma (Google AI Studio)
```

## Setup rapide

### 1. Base de données

```bash
createdb mg_assistant
psql mg_assistant -f db/schema.sql
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env   # remplir DATABASE_URL et GOOGLE_AI_API_KEY
npm run seed            # charge data/fiches.json + génère les embeddings
npm start                # démarre sur le port 3001
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev              # démarre sur le port 3000
```

## Le garde-fou anti-hallucination (important pour la démo et le pitch)

Gemma ne répond **jamais** à partir de sa connaissance générale — uniquement à partir des fiches
retrouvées par le RAG (`retrieval.js`). Si aucune fiche pertinente n'est trouvée (distance vectorielle
au-dessus du seuil), le système répond explicitement qu'il ne sait pas et oriente vers le fokontany —
plutôt que d'inventer une réponse plausible mais fausse. C'est un choix de conception assumé, pas une
limitation cachée : à mentionner clairement dans le write-up et la démo.

## État des données (`data/fiches.json`)

11 fiches sourcées depuis Torolalana (torolalana.gov.mg, portail officiel du gouvernement malgache) et
Foncier & Développement. **2 fiches sont marquées `"note"` comme "à enrichir"** (permis de construire,
certificat foncier) — leurs pièces requises précises n'étaient pas détaillées dans les sources consultées.
Ne pas les compléter par supposition : soit les enrichir avec une source vérifiée avant la démo, soit les
laisser telles quelles pour démontrer le garde-fou en action.

## Élargir le corpus : le scraper (`scraper/`)

Un scraper Puppeteer en 4 étapes (découverte → extraction → structuration via Gemma → fusion) permet de
récupérer bien plus de démarches depuis Torolalana automatiquement. **Voir `scraper/README.md` pour le
mode d'emploi complet.** Résumé :

```bash
cd scraper && npm install
node discover.js && node extract.js
GOOGLE_AI_API_KEY=xxx node structure.js
# → relire data/fiches_scraped.json avant de continuer
node merge.js
```

⚠️ Ne pas sauter l'étape de relecture humaine avant `merge.js` — les fiches scrapées sortent avec
`verifie: false` par défaut, exactement pour forcer cette vérification avant mise en production.

## Ce qui reste à faire avant la démo

- [ ] Lancer le scraper pour élargir significativement le corpus
- [ ] Relire et corriger les fiches scrapées avant de les fusionner
- [ ] Compléter ou retirer les fiches marquées "non vérifiées"
- [ ] Tester chaque scénario de démo 3-4 fois pour éliminer les réponses instables
- [ ] Choisir le persona et écrire le script de la vidéo démo (~2 min)
- [ ] Rédiger le write-up Kaggle (problème, catégorie, rôle exact de Gemma, limites assumées)
