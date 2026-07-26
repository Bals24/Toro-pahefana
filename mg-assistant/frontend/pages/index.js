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
        <title>Assistant Démarches Madagascar | Simplifiez vos démarches</title>
        <meta name="description" content="Simplifiez vos démarches administratives à Madagascar avec l'IA" />
        <link rel="icon" href="/logo.jfif" />
      </Head>

      <main className={styles.container}>
        <Header />

        {!mode && (
          <div className={styles.hero}>
            <h2>Simplifiez vos démarches administratives</h2>
            <p>Comprenez un document ou découvrez comment l'obtenir, avec des réponses claires et fiables.</p>

            <div className={styles.modeChoice}>
              <button className={styles.modeButton} onClick={() => setMode('document')}>
                <span></span>
                <span>J'ai un document</span>
                <span className={styles.subtitle}>Je veux comprendre ce qu'il dit et quoi faire</span>
              </button>
              <button className={styles.modeButton} onClick={() => setMode('recherche')}>
                <span></span>
                <span>Je cherche une démarche</span>
                <span className={styles.subtitle}>Je veux savoir comment l'obtenir étape par étape</span>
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