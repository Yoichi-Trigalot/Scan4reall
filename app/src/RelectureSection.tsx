import { useEffect, useState, type ChangeEvent } from 'react'
import { addCorrection, ajouterAuLexique, saveTextes, type Correction, type Serie, type TexteBrut, type Tome } from './db'
import type { Nettoyage } from './nettoyage'
import type { Page } from './pages'
import { appliquerResultat, relectureVersJson, resultatDepuisJson, type RapportRelecture } from './relecture'
import type { MotSuspect, PageARevoir } from './verification'

type Props = {
  serie: Serie
  tome: Tome
  pages: Page[]
  textes: Map<number, TexteBrut>
  nettoyage?: Nettoyage
  lexique: Set<string>
  corrections: Correction[]
  suspects: MotSuspect[]
  aRevoir: PageARevoir[]
  onChange: () => void
}

export default function RelectureSection(props: Props) {
  const { serie, tome, pages, textes, nettoyage, corrections, onChange } = props
  const [rapport, setRapport] = useState<RapportRelecture>()
  const [erreur, setErreur] = useState('')
  const [lien, setLien] = useState<{ url: string; nom: string }>()

  useEffect(() => () => (lien ? URL.revokeObjectURL(lien.url) : undefined), [lien])

  async function exporter() {
    if (!nettoyage) return
    setErreur('')
    const nom = `T${String(tome.numero).padStart(2, '0')}-relecture.json`
    const json = relectureVersJson({ ...props, serie: serie.titre, nettoyage })
    const fichier = new File([json], nom, { type: 'application/json' })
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
    setRapport(undefined)
    try {
      const r = resultatDepuisJson(await fichier.text(), tome)
      const a = appliquerResultat(r, tome, pages, textes, corrections)
      await ajouterAuLexique(serie.id, a.mots)
      for (const c of a.corrections) await addCorrection(c)
      await saveTextes(a.textes)
      setRapport(a.rapport)
      onChange()
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  return (
    <section>
      <h2>Relecture par Claude</h2>
      <p className="muted small">
        Exporte le texte du tome et les photos des Pages (Envoyer au raccourci OCR, puis Enregistrer dans Fichiers),
        donne-les à Claude, puis importe son résultat. Tout ce qu’il ajoute se défait ici.
      </p>
      <div className="actions">
        <button onClick={exporter} disabled={!nettoyage}>
          Exporter le texte pour Claude
        </button>
        <label className="file-button secondary">
          Importer le résultat
          <input type="file" accept=".json,application/json" onChange={importer} />
        </label>
      </div>
      {lien && (
        <p className="small">
          <a href={lien.url} download={lien.nom}>
            Télécharger {lien.nom}
          </a>
        </p>
      )}
      {rapport && (
        <p className="muted small">
          {rapport.mots} mot(s) au Lexique · {rapport.corrections} Correction(s) · {rapport.textes} Page(s)
          retranscrite(s)
          {rapport.rejetes > 0 && ` · ${rapport.rejetes} refusé(s) : Page absente ou Captures changées depuis l’export`}
        </p>
      )}
      {erreur && <p className="error">{erreur}</p>}
    </section>
  )
}
