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
      setStep('📷 Lecture du document…');
      const imageBase64 = await fileToBase64(file);

      setStep('🔎 Gemma identifie le type de document…');
      await new Promise((r) => setTimeout(r, 600));

      setStep('🧭 Gemma détermine la démarche à effectuer…');

      // ✅ CORRIGÉ : ajout de /api/
      const res = await fetch(`${backendUrl}/api/analyze-document`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64 }),
      });

      if (!res.ok) throw new Error('Erreur serveur');
      const data = await res.json();
      setResult(data);
    } catch (err) {
      console.error('Erreur:', err);
      setError('Une erreur est survenue. Réessayez ou vérifiez la photo.');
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

      <label className={styles.uploadBox}>
        <input type="file" accept="image/*" capture="environment" onChange={handleFile} disabled={loading} hidden />
        📄 Choisir une photo
      </label>

      {loading && <p className={styles.loadingStep}>{step}</p>}
      {error && <p className={styles.error}>{error}</p>}

      {result?.documentType && (
        <div className={styles.pipelineSteps}>
          <span>📄 Document identifié : <strong>{result.documentType}</strong></span>
          <span>🧭 Démarche associée : <strong>{result.demarcheIdentifiee}</strong></span>
        </div>
      )}

      {result && <ResultatCard result={result} />}
    </div>
  );
}