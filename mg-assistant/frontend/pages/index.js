// frontend/pages/index.js
import { useState } from 'react';
import Head from 'next/head';
import Header from '../components/Header';
import ModeDocument from '../components/ModeDocument';
import ModeRecherche from '../components/ModeRecherche';
import styles from '../styles/Home.module.css';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

export default function Home() {
  const [mode, setMode] = useState(null);

  return (
    <>
      <Head>
        <title>Assistant Démarches Madagascar</title>
        <meta name="description" content="Simplifiez vos démarches administratives à Madagascar avec l'IA" />
        <link rel="icon" href="/logo.jfif" />
      </Head>

      <main className={styles.container}>
        <Header />

        {!mode && (
          <div className={styles.hero}>
            <h2>Simplifiez vos démarches</h2>
            <p>Comprendre un document ou savoir comment l'obtenir — en langage simple.</p>

            <div className={styles.modeChoice}>
              <button className={styles.modeButton} onClick={() => setMode('document')}>
                <span>📄</span>
                J'ai un document
                <span>Je veux comprendre ce qu'il dit</span>
              </button>
              <button className={styles.modeButton} onClick={() => setMode('recherche')}>
                <span>🔍</span>
                Je cherche une démarche
                <span>Je veux savoir comment l'obtenir</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'document' && (
          <ModeDocument backendUrl={BACKEND_URL} onBack={() => setMode(null)} />
        )}
        {mode === 'recherche' && (
          <ModeRecherche backendUrl={BACKEND_URL} onBack={() => setMode(null)} />
        )}
      </main>
    </>
  );
}