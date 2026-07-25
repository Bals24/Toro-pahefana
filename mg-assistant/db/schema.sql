-- Assistant administratif Gemma — schéma PostgreSQL + pgvector
-- Prérequis : CREATE EXTENSION vector; (nécessite l'extension pgvector installée sur le serveur)

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS fiches (
    id              TEXT PRIMARY KEY,           -- ex: 'acte-naissance'
    titre           TEXT NOT NULL,
    categorie       TEXT NOT NULL,
    description     TEXT NOT NULL,
    pieces_requises JSONB DEFAULT '[]',
    lieu            TEXT,
    cout            TEXT,
    delai           TEXT,
    contact         TEXT,
    documents_delivres TEXT,
    note            TEXT,                       -- ex: "fiche à enrichir avant démo"
    source_url      TEXT NOT NULL,
    langue_source   TEXT DEFAULT 'fr',
    verifie         BOOLEAN DEFAULT true,        -- false si fiche squelette non complétée
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- Embeddings du contenu texte concaténé de chaque fiche (titre + description + pièces requises)
-- Dimension à ajuster selon le modèle d'embedding utilisé (ex: 768 pour un modèle Gemma/embedding standard)
CREATE TABLE IF NOT EXISTS fiche_embeddings (
    fiche_id    TEXT REFERENCES fiches(id) ON DELETE CASCADE,
    embedding   vector(768),
    PRIMARY KEY (fiche_id)
);

-- Index de recherche vectorielle par similarité cosinus
CREATE INDEX IF NOT EXISTS fiche_embeddings_idx
    ON fiche_embeddings USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

-- Table de log des requêtes utilisateur (utile pour la démo + amélioration continue)
CREATE TABLE IF NOT EXISTS requetes_log (
    id          SERIAL PRIMARY KEY,
    mode        TEXT NOT NULL,          -- 'analyse_document' ou 'recherche_procedure'
    input_text  TEXT,                   -- texte extrait par la vision, ou démarche sélectionnée
    fiche_trouvee TEXT,                 -- id de la fiche retournée, NULL si aucune correspondance
    reponse_gemma TEXT,
    created_at  TIMESTAMPTZ DEFAULT now()
);
