import { X } from '@phosphor-icons/react'
import { useState } from 'react'
import { putChapitres, putTexte, type TexteBrut, type Tome } from './db'
import type { Connu, Nettoyage } from './nettoyage'
import PageImage from './PageImage'
import { pageName, type Page } from './pages'
import TexteView from './TexteView'
import { Fleche, Note, Retour, TitreEcran } from './ui'
import type { Motif } from './verification'

const MOTIFS: Record<Motif, string> = {
  vide: 'OCR vide : page blanche, ou page entière manquée par l’OCR ?',
  illisible: 'Probablement du texte du verso vu par transparence.',
  courte: 'Bien plus courte que ses voisines : l’OCR a peut-être sauté des lignes, à comparer avec la photo.',
  suspects: 'Contient encore des Mots suspects.',
}

type Props = {
  tome: Tome
  page: Page
  texte: TexteBrut
  motifs: Motif[]
  nettoyage?: Nettoyage
  connu?: Connu
  onChange: () => void
  onBack: () => void
  onNext?: () => void
}

export default function PageDetail({ tome, page, texte, motifs, nettoyage, connu, onChange, onBack, onNext }: Props) {
  const [edition, setEdition] = useState<string>()
  // Title of a chapter being added by hand at the start of this Page
  const [nouveauChapitre, setNouveauChapitre] = useState<string>()

  async function enregistrer(t: TexteBrut) {
    await putTexte(t)
    onChange()
  }

  return (
    <>
      <Retour label="Vérification" onClick={onBack} />
      <TitreEcran>
        <span className="code">{pageName(tome.numero, page.rang)}</span>
      </TitreEcran>

      <section>
        {motifs.map((m) => (
          <Note key={m}>{MOTIFS[m]}</Note>
        ))}
        <div className="y-card page-viewer">
          <PageImage page={page} />
        </div>

        {edition === undefined ? (
          <TexteView rang={page.rang} texte={texte} nettoyage={nettoyage} connu={connu} />
        ) : (
          <>
            <label className="y-fieldset">
              <span className="y-label">Texte brut de l’OCR, avant nettoyage</span>
              <textarea className="y-field edition" value={edition} onChange={(e) => setEdition(e.target.value)} />
              <span className="y-hint">Corriger ce qui diffère de la photo, sans rien reformuler.</span>
            </label>
            <div className="actions">
              <button
                className="y-btn y-btn--ink"
                onClick={async () => {
                  // The OCR's original is kept once, at the first hand edit
                  await enregistrer({ ...texte, texte: edition, texteOcr: texte.texteOcr ?? texte.texte })
                  setEdition(undefined)
                }}
              >
                Enregistrer
              </button>
              <button className="y-btn" onClick={() => setEdition(undefined)}>
                Annuler
              </button>
            </div>
          </>
        )}

        {nouveauChapitre !== undefined && (
          <form
            className="form-ligne"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!nouveauChapitre.trim()) return
              await putChapitres([
                { tomeId: tome.id, rang: page.rang, statut: 'confirme', titre: nouveauChapitre.trim(), niveau: 2 },
              ])
              setNouveauChapitre(undefined)
              onChange()
            }}
          >
            <label className="y-fieldset">
              <span className="y-label">Chapitre qui commence à cette Page</span>
              <input
                className="y-field"
                autoFocus
                value={nouveauChapitre}
                onChange={(e) => setNouveauChapitre(e.target.value)}
                placeholder="Titre"
              />
            </label>
            <button type="submit" className="y-btn y-btn--ink">
              Ajouter
            </button>
            <button
              type="button"
              className="y-btn y-btn--icon"
              aria-label="Fermer"
              onClick={() => setNouveauChapitre(undefined)}
            >
              <X weight="light" />
            </button>
          </form>
        )}

        <div className="actions">
          {edition === undefined && !texte.ignoree && (
            <button className="y-btn" onClick={() => setEdition(texte.texte)}>
              Modifier le texte brut
            </button>
          )}
          {texte.texteOcr !== undefined && edition === undefined && (
            <button
              className="y-btn"
              onClick={() => enregistrer({ ...texte, texte: texte.texteOcr!, texteOcr: undefined })}
            >
              Rétablir le texte de l’OCR
            </button>
          )}
          <button className="y-btn" onClick={() => enregistrer({ ...texte, ignoree: !texte.ignoree })}>
            {texte.ignoree ? 'Réintégrer la Page' : 'Ignorer cette Page'}
          </button>
          {nouveauChapitre === undefined && !texte.ignoree && (
            <button className="y-btn" onClick={() => setNouveauChapitre('')}>
              Ajouter un chapitre ici
            </button>
          )}
        </div>
      </section>

      {onNext && (
        <button className="y-btn y-btn--primary y-btn--wide principal" onClick={onNext}>
          Page à revoir suivante <Fleche />
        </button>
      )}
    </>
  )
}
