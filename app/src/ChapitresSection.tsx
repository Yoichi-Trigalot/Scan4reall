import { useState } from 'react'
import type { ChapitreVue } from './chapitres'
import { deleteChapitre, putChapitres, type Chapitre, type Tome } from './db'
import { pageName } from './pages'
import { Aide, TitreSection } from './ui'

type Props = { n: number; tome: Tome; vues: ChapitreVue[]; onPage: (rang: number) => void; onChange: () => void }

const STATUTS: Record<ChapitreVue['statut'], string> = { suggere: 'À confirmer', confirme: 'Confirmé', rejete: 'Rejeté' }

export default function ChapitresSection({ n, tome, vues, onPage, onChange }: Props) {
  const [renommage, setRenommage] = useState<{ cle: string; titre: string }>()

  // Records or updates the decision on a chapter
  async function decider(v: ChapitreVue, patch: Partial<Chapitre>) {
    const base = v.decision ?? {
      tomeId: tome.id,
      suggestion: v.cle,
      rang: v.rang,
      titre: v.titre,
      niveau: v.niveau,
      statut: 'confirme' as const,
    }
    await putChapitres([{ ...base, ...patch }])
    onChange()
  }

  const aConfirmer = vues.filter((v) => v.statut === 'suggere')
  const confirmes = vues.filter((v) => v.statut === 'confirme').length

  return (
    <section>
      <TitreSection n={n} aside={`${confirmes} / ${vues.length} confirmés`}>
        Chapitres
      </TitreSection>
      {vues.length === 0 && <Aide>Aucun titre détecté pour l’instant.</Aide>}
      {aConfirmer.length > 1 && (
        <div className="actions">
          <button
            className="y-link"
            onClick={async () => {
              await putChapitres(
                aConfirmer.map((v) => ({
                  tomeId: tome.id,
                  suggestion: v.cle,
                  rang: v.rang,
                  titre: v.titre,
                  niveau: v.niveau,
                  statut: 'confirme' as const,
                })),
              )
              onChange()
            }}
          >
            Tout confirmer ({aConfirmer.length})
          </button>
        </div>
      )}
      {vues.length > 0 && (
        <ul className="y-list">
          {vues.map((v) => (
            <li key={v.cle} className={`chapitre ${v.statut}`}>
              <div className="chapitre-ligne">
                <span className={`chapitre-titre ${v.niveau === 2 ? 'niveau-2' : ''}`}>
                  {renommage?.cle === v.cle ? null : v.titre}
                </span>
                <span className={`y-badge ${v.statut === 'confirme' ? 'y-badge--ink' : ''}`}>{STATUTS[v.statut]}</span>
              </div>
              {renommage?.cle === v.cle && (
                <form
                  className="form-ligne"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (renommage.titre.trim()) await decider(v, { titre: renommage.titre.trim(), statut: 'confirme' })
                    setRenommage(undefined)
                  }}
                >
                  <label className="y-fieldset">
                    <span className="y-label">Titre du chapitre</span>
                    <input
                      className="y-field"
                      autoFocus
                      value={renommage.titre}
                      onChange={(e) => setRenommage({ cle: v.cle, titre: e.target.value })}
                    />
                  </label>
                  <button type="submit" className="y-btn y-btn--ink">
                    Renommer
                  </button>
                </form>
              )}
              <div className="actions">
                <button className="y-link code" onClick={() => onPage(v.rang)}>
                  {pageName(tome.numero, v.rang)}
                </button>
                {v.statut !== 'confirme' && (
                  <button className="y-link" onClick={() => decider(v, { statut: 'confirme' })}>
                    Confirmer
                  </button>
                )}
                {v.statut !== 'rejete' && !(v.decision && !v.decision.suggestion) && (
                  <button className="y-link" onClick={() => decider(v, { statut: 'rejete' })}>
                    Rejeter
                  </button>
                )}
                {renommage?.cle !== v.cle && (
                  <button className="y-link" onClick={() => setRenommage({ cle: v.cle, titre: v.titre })}>
                    Renommer
                  </button>
                )}
                {v.decision && !v.decision.suggestion && (
                  <button
                    className="y-link y-link--err"
                    onClick={async () => {
                      await deleteChapitre(v.decision!.id)
                      onChange()
                    }}
                  >
                    Supprimer
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
