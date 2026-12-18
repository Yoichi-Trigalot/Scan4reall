import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import type { OnDeleted, View } from './App'
import CaptureView from './CaptureView'
import PagesView from './PagesView'
import {
  countCaptures,
  deleteCapture,
  deleteTome,
  getSerie,
  getTome,
  lastCapture,
  openSession,
  updateTome,
  type Capture,
  type Serie,
  type Session,
  type Tome,
} from './db'
import { FINE, nombre, pluriel } from './format'
import { texteValide } from './pages'
import { Erreur, Fleche, Retour, TitreEcran, TitreSection } from './ui'
import { useConfirmer } from './confirmer'
import { useTexteTome } from './useTexteTome'

type Props = { tomeId: string; navigate: (v: View) => void; onDeleted: OnDeleted }

export default function SessionScreen({ tomeId, navigate, onDeleted }: Props) {
  const [tome, setTome] = useState<Tome>()
  const [serie, setSerie] = useState<Serie>()
  const [session, setSession] = useState<Session>()

  useEffect(() => {
    ;(async () => {
      const t = await getTome(tomeId)
      if (!t) return
      setTome(t)
      setSerie(await getSerie(t.serieId))
      // Opening the screen counts as resuming: bumps majLe so it tops the "Reprendre" list
      setSession(await openSession(tomeId))
    })()
  }, [tomeId])

  if (!tome || !serie || !session) return null
  return (
    <SessionTome
      tome={tome}
      serie={serie}
      session={session}
      onTome={setTome}
      navigate={navigate}
      onDeleted={onDeleted}
    />
  )
}

type TomeProps = {
  tome: Tome
  serie: Serie
  session: Session
  onTome: (t: Tome) => void
  navigate: (v: View) => void
  onDeleted: OnDeleted
}

function SessionTome({ tome, serie, session, onTome, navigate, onDeleted }: TomeProps) {
  const confirmer = useConfirmer()
  const tomeId = tome.id
  const [numero, setNumero] = useState(String(tome.numero))
  const [titre, setTitre] = useState(tome.titre)
  const [erreur, setErreur] = useState('')
  const [nbCaptures, setNbCaptures] = useState(0)
  const [derniere, setDerniere] = useState<Capture>()
  const [apercu, setApercu] = useState('')
  const texteTome = useTexteTome(tome, nbCaptures)
  const { pages, textes } = texteTome

  const refreshCaptures = useCallback(async () => {
    setNbCaptures(await countCaptures(tomeId))
    setDerniere(await lastCapture(tomeId))
  }, [tomeId])

  useEffect(() => {
    refreshCaptures()
  }, [refreshCaptures])

  useEffect(() => {
    if (!derniere) return
    const url = URL.createObjectURL(derniere.blob)
    setApercu(url)
    return () => URL.revokeObjectURL(url)
  }, [derniere])

  async function onUpdate(e: FormEvent) {
    e.preventDefault()
    const n = Number(numero)
    if (!Number.isInteger(n) || n < 1) {
      setErreur('Le numéro doit être un entier positif.')
      return
    }
    try {
      await updateTome(tomeId, n, titre.trim())
      const t = await getTome(tomeId)
      if (t) onTome(t)
      setErreur('')
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  async function onDelete() {
    const detail = nbCaptures > 0 ? `Sa Session et ses ${pluriel(nbCaptures, 'Capture')} partent avec lui. ` : ''
    const ok = await confirmer({
      titre: `Supprimer le tome ${tome.numero} ?`,
      message: `${detail}Annulation possible pendant 10 secondes.`,
      action: 'Supprimer',
      danger: true,
    })
    if (!ok) return
    const snapshot = await deleteTome(tomeId)
    onDeleted(`Tome ${tome.numero} supprimé`, snapshot, { kind: 'session', tomeId })
    navigate({ kind: 'serie', serieId: serie.id })
  }

  const unchanged = numero === String(tome.numero) && titre.trim() === tome.titre
  const nbAvecTexte = pages.filter((p) => texteValide(textes.get(p.rang), p)).length
  const pctTexte = pages.length > 0 ? Math.round((nbAvecTexte / pages.length) * 100) : 0
  const demarree = new Date(session.demarreeLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

  // Sections are numbered in screen order; Pages brings three of its own (Pages, OCR, import)
  const nDerniere = derniere ? 2 : 1
  const nPages = nDerniere + 1
  const nModifier = pages.length > 0 ? nPages + 3 : nPages

  return (
    <>
      <Retour label={serie.titre} onClick={() => navigate({ kind: 'serie', serieId: serie.id })} />
      <TitreEcran sousTitre={tome.titre || undefined}>Tome {tome.numero}</TitreEcran>

      <div className="y-card y-card--hero hero">
        <p className="y-legende y-legende--live">Session · depuis le {demarree}</p>
        <div className="y-big">
          <b>{nombre(nbCaptures)}</b>
          <span>{nbCaptures > 1 ? 'Captures' : 'Capture'}</span>
        </div>
        <div className="y-gauge" style={{ '--value': `${pctTexte}%` } as CSSProperties}>
          <i />
        </div>
        <div className="y-gauge-meta">
          <span>
            Texte OCR {nombre(nbAvecTexte)} / {nombre(pages.length)}
          </span>
          <span>
            {pctTexte}
            {FINE}%
          </span>
        </div>
      </div>

      <section>
        <TitreSection n={1}>Capture</TitreSection>
        <CaptureView tomeId={tomeId} onCaptured={refreshCaptures} />
      </section>

      {derniere && (
        <section>
          <TitreSection n={nDerniere} aside={`n° ${derniere.ordre}`}>
            Dernière Capture
          </TitreSection>
          <figure className="y-card derniere-capture">
            <img src={apercu} alt={`Dernière Capture, n° ${derniere.ordre}`} />
            <figcaption>
              <span className="y-meta">
                {derniere.largeur}×{derniere.hauteur} · {nombre(Math.round(derniere.blob.size / 1024))}
                {FINE}Ko
              </span>
              <button
                className="y-link y-link--err"
                onClick={async () => {
                  await deleteCapture(derniere.id)
                  await refreshCaptures()
                }}
              >
                Supprimer
              </button>
            </figcaption>
          </figure>
        </section>
      )}

      {pages.length > 0 && <PagesView tome={tome} n={nPages} texteTome={texteTome} />}

      <button
        className="y-btn y-btn--primary y-btn--wide principal"
        onClick={() => navigate({ kind: 'verification', tomeId })}
      >
        Vérifier le texte <Fleche />
      </button>

      <section>
        <TitreSection n={nModifier}>Modifier le tome</TitreSection>
        <form onSubmit={onUpdate} className="y-card formulaire">
          <div className="form-ligne">
            <label className="y-fieldset etroit">
              <span className="y-label">Tome</span>
              <input
                className="y-field y-field--num"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                inputMode="numeric"
                aria-invalid={erreur ? true : undefined}
              />
            </label>
            <label className="y-fieldset">
              <span className="y-label">Titre (facultatif)</span>
              <input className="y-field" value={titre} onChange={(e) => setTitre(e.target.value)} />
            </label>
          </div>
          {erreur && <Erreur>{erreur}</Erreur>}
          <div className="actions">
            <button type="submit" className="y-btn y-btn--ink" disabled={unchanged}>
              Enregistrer
            </button>
            <button type="button" className="y-btn y-btn--danger" onClick={onDelete}>
              Supprimer le tome
            </button>
          </div>
        </form>
      </section>
    </>
  )
}
