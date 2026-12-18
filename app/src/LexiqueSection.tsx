import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { ajouterAuLexique, getLexique, type Serie } from './db'
import { pluriel } from './format'
import { lexiqueDepuisJson, lexiqueVersJson } from './lexiqueFichier'
import { Aide, Erreur, TitreSection } from './ui'

export default function LexiqueSection({ n, serie }: { n: number; serie: Serie }) {
  const [mots, setMots] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')
  const [lien, setLien] = useState<{ url: string; nom: string }>()

  const charger = useCallback(async () => setMots((await getLexique(serie.id)).mots), [serie.id])

  useEffect(() => {
    charger()
  }, [charger])

  useEffect(() => () => (lien ? URL.revokeObjectURL(lien.url) : undefined), [lien])

  async function exporter() {
    setErreur('')
    const nom = `Lexique - ${serie.titre.replace(/[\\/:*?"<>|]/g, '')}.json`
    const fichier = new File([lexiqueVersJson(serie.titre, mots)], nom, { type: 'application/json' })
    if (!navigator.canShare?.({ files: [fichier] })) {
      setLien({ url: URL.createObjectURL(fichier), nom })
      return
    }
    try {
      await navigator.share({ files: [fichier] })
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setErreur(`Partage échoué : ${(err as Error).message}`)
    }
  }

  async function importer(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setErreur('')
    try {
      const importes = lexiqueDepuisJson(await fichier.text())
      const avant = new Set(mots)
      // Merge only: an import never removes a word validated since the backup
      await ajouterAuLexique(serie.id, importes)
      await charger()
      const nouveaux = importes.filter((m) => !avant.has(m)).length
      const deja = importes.length - nouveaux
      setMessage(`${pluriel(nouveaux, 'mot ajouté', 'mots ajoutés')}, ${pluriel(deja, 'déjà présent', 'déjà présents')}.`)
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  return (
    <section>
      <TitreSection n={n} aside={pluriel(mots.length, 'mot')}>
        Lexique
      </TitreSection>
      <div className="y-card formulaire">
        <p className="secondaire y-muted">
          Les noms validés pour toute la série. À sauvegarder dans Fichiers ou iCloud Drive : sinon il ne vit que dans
          cet iPhone.
        </p>
        <div className="actions">
          <button className="y-btn" onClick={exporter} disabled={mots.length === 0}>
            Sauvegarder
          </button>
          <label className="y-btn">
            Restaurer depuis un fichier
            <input type="file" accept=".json,application/json" onChange={importer} />
          </label>
        </div>
        {lien && (
          <p className="secondaire">
            <a href={lien.url} download={lien.nom}>
              Télécharger {lien.nom}
            </a>
          </p>
        )}
        {message && <Aide>{message}</Aide>}
        {erreur && <Erreur>{erreur}</Erreur>}
      </div>
    </section>
  )
}
