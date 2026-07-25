import { useState } from 'react';
import ResultatCard from './ResultatCard';
import styles from '../styles/Home.module.css';

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function ModeDocument({ backendUrl, onBack }) {
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      setStep('Lecture du document…');
      const imageBase64 = await fileToBase64(file);

      setStep('Gemma analyse le document et recherche les informations vérifiées…');
      const res = await fetch(`${backendUrl}/analyze-document`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64 }),
      });

      if (!res.ok) throw new Error('Erreur serveur');
      const data = await res.json();
      setResult(data);
    } catch (err) {
      setError("Une erreur est survenue. Réessayez ou vérifiez la photo.");
    } finally {
      setLoading(false);
      setStep('');
    }
  }

  return (
    <div className={styles.modeContainer}>
      <button className={styles.backButton} onClick={onBack}>← Retour</button>
      <h2>J&apos;ai un document</h2>
      <p>Prenez une photo claire du document, ou choisissez-en une.</p>

      <input type="file" accept="image/*" capture="environment" onChange={handleFile} disabled={loading} />

      {loading && <p className={styles.loadingStep}>{step}</p>}
      {error && <p className={styles.error}>{error}</p>}
      {result && <ResultatCard result={result} />}
    </div>
  );
}
