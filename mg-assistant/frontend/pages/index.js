import { useState } from 'react';
import ModeDocument from '../components/ModeDocument';
import ModeRecherche from '../components/ModeRecherche';
import styles from '../styles/Home.module.css';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

export default function Home() {
  const [mode, setMode] = useState(null); // 'document' | 'recherche' | null

  return (
    <main className={styles.container}>
      <h1 className={styles.title}>Assistant Démarches</h1>
      <p className={styles.subtitle}>
        Comprendre un document administratif, ou savoir comment l&apos;obtenir — en langage simple.
      </p>

      {!mode && (
        <div className={styles.modeChoice}>
          <button className={styles.modeButton} onClick={() => setMode('document')}>
            📄 J&apos;ai un document
            <span>Je veux comprendre ce qu&apos;il dit</span>
          </button>
          <button className={styles.modeButton} onClick={() => setMode('recherche')}>
            🔍 Je cherche une démarche
            <span>Je veux savoir comment l&apos;obtenir</span>
          </button>
        </div>
      )}

      {mode === 'document' && (
        <ModeDocument backendUrl={BACKEND_URL} onBack={() => setMode(null)} />
      )}
      {mode === 'recherche' && (
        <ModeRecherche backendUrl={BACKEND_URL} onBack={() => setMode(null)} />
      )}
    </main>
  );
}
