import { useState, type ChangeEvent } from 'react'
import { saveTextes, type TexteBrut, type Tome } from './db'
import { attach, parseOcr, type ImportReport } from './ocrImport'
import type { Page } from './pages'
import { Aide, Erreur, TitreSection } from './ui'
import { useConfirmer } from './confirmer'

type Props = { n: number; tome: Tome; pages: Page[]; textes: Map<number, TexteBrut>; onImported: () => void }

export default function ImportView({ n, tome, pages, textes: existants, onImported }: Props) {
  const confirmer = useConfirmer()
  const [report, setReport] = useState<ImportReport>()
  const [error, setError] = useState('')

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length === 0) return
    setError('')
    try {
      // One file per exported batch: markers make their order irrelevant
      const entries = (await Promise.all(files.map((f) => f.text()))).flatMap(parseOcr)
      if (entries.length === 0) {
        setError('Aucun marqueur === T..-R.... === trouvé : est-ce bien le fichier du raccourci ?')
        return
      }
      const { textes, report } = attach(entries, tome, pages)
      const corriges = textes.filter((t) => existants.get(t.rang)?.texteOcr !== undefined)
      if (
        corriges.length > 0 &&
        !(await confirmer({
          titre: 'Remplacer les corrections ?',
          message: `${corriges.length} Page${corriges.length > 1 ? 's corrigées' : ' corrigée'} à la main ${corriges.length > 1 ? 'seront remplacées' : 'sera remplacée'} par ce nouvel OCR.`,
          action: 'Remplacer',
          danger: true,
        }))
      ) {
        return
      }
      // A re-import keeps the decision to ignore a Page
      for (const t of textes) if (existants.get(t.rang)?.ignoree) t.ignoree = true
      await saveTextes(textes)
      setReport(report)
      onImported()
    } catch (err) {
      setError(`Import échoué : ${(err as Error).message}`)
    }
  }

  return (
    <section>
      <TitreSection n={n}>Importer le texte OCR</TitreSection>
      <div className="actions">
        <label className="y-btn">
          Choisir les fichiers .txt
          <input type="file" accept=".txt,text/plain" multiple onChange={onFiles} />
        </label>
      </div>
      {report && (
        <Aide>
          {report.importes} Page{report.importes > 1 ? 's' : ''} importée{report.importes > 1 ? 's' : ''}
          {report.vides > 0 && `, dont ${report.vides} sans texte`}
          {report.autreTome > 0 && ` · ${report.autreTome} ignorée(s) : autre tome`}
          {report.rangInconnu > 0 && ` · ${report.rangInconnu} ignorée(s) : Rang absent de ce tome`}
        </Aide>
      )}
      {error && <Erreur>{error}</Erreur>}
    </section>
  )
}
