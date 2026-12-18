import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { putTexte, type Tome } from './db'
import ExportView from './ExportView'
import { nombre } from './format'
import ImportView from './ImportView'
import PageImage from './PageImage'
import { pageName, texteValide } from './pages'
import TexteView from './TexteView'
import { Aide, Erreur, TitreSection } from './ui'
import type { useTexteTome } from './useTexteTome'

// Uses three section numbers: n (Pages), n + 1 (OCR export), n + 2 (OCR import)
type Props = { tome: Tome; n: number; texteTome: ReturnType<typeof useTexteTome> }

export default function PagesView({ tome, n, texteTome }: Props) {
  const { pages, textes, connu, nettoyage, erreurDico, recharger } = texteTome
  const [index, setIndex] = useState(0)

  if (pages.length === 0) return null

  const i = Math.min(index, pages.length - 1)
  const page = pages[i]
  const texte = textes.get(page.rang)

  return (
    <>
      <section>
        <TitreSection n={n} aside={`${pageName(tome.numero, 1)} → ${pageName(tome.numero, pages.length)}`}>
          {nombre(pages.length)} Pages
        </TitreSection>
        <div className="y-card page-viewer">
          <PageImage page={page} />
        </div>
        <div className="page-nav">
          <button
            className="y-btn y-btn--icon"
            onClick={() => setIndex(i - 1)}
            disabled={i === 0}
            aria-label="Page précédente"
          >
            <CaretLeft weight="light" />
          </button>
          <div>
            <span className="code">{pageName(tome.numero, page.rang)}</span>
            <span className="y-meta">
              {page.cote} de la Capture n° {page.capture.ordre}
            </span>
          </div>
          <button
            className="y-btn y-btn--icon"
            onClick={() => setIndex(i + 1)}
            disabled={i === pages.length - 1}
            aria-label="Page suivante"
          >
            <CaretRight weight="light" />
          </button>
        </div>

        {!texte && <Aide>Pas encore de texte OCR pour cette Page.</Aide>}
        {texte && !texteValide(texte, page) && (
          <Erreur>
            Les Captures ont changé depuis l’import : ce texte appartenait à une autre Page. Réexporter et réimporter
            ce lot.
          </Erreur>
        )}
        {texteValide(texte, page) && (
          <>
            <TexteView rang={page.rang} texte={texte} nettoyage={nettoyage} connu={connu} />
            {/* Ignored Pages drop out of the verification lists: this viewer is the only way back to them */}
            <div className="actions">
              <button
                className="y-btn"
                onClick={async () => {
                  await putTexte({ ...texte, ignoree: !texte.ignoree })
                  await recharger()
                }}
              >
                {texte.ignoree ? 'Réintégrer la Page' : 'Ignorer cette Page'}
              </button>
            </div>
          </>
        )}
        {erreurDico && <Erreur>{erreurDico} : Mots suspects non calculés.</Erreur>}
      </section>

      {/* Keyed on the count: adding or removing a Capture discards a stale prepared batch */}
      <ExportView key={pages.length} n={n + 1} tome={tome} pages={pages} />
      <ImportView n={n + 2} tome={tome} pages={pages} textes={textes} onImported={recharger} />
    </>
  )
}
