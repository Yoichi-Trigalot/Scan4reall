import { CaretRight } from '@phosphor-icons/react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { OnDeleted, View } from './App'
import LexiqueSection from './LexiqueSection'
import {
  countCaptures,
  createTome,
  deleteSerie,
  getSerie,
  listSessions,
  listTomes,
  updateSerie,
  type Serie,
  type Session,
  type Tome,
} from './db'
import { pluriel } from './format'
import { Erreur, Retour, TitreEcran, TitreSection } from './ui'
import { useConfirmer } from './confirmer'

type Props = { serieId: string; navigate: (v: View) => void; onDeleted: OnDeleted }

export default function SerieScreen({ serieId, navigate, onDeleted }: Props) {
  const confirmer = useConfirmer()
  const [serie, setSerie] = useState<Serie>()
  const [tomes, setTomes] = useState<Tome[]>([])
  const [sessions, setSessions] = useState<Map<string, Session>>(new Map())
  const [numero, setNumero] = useState('')
  const [titre, setTitre] = useState('')
  const [erreur, setErreur] = useState('')

  const [nouveauTitre, setNouveauTitre] = useState('')
  const [auteur, setAuteur] = useState('')

  const load = useCallback(async () => {
    const s = await getSerie(serieId)
    setSerie(s)
    setNouveauTitre(s?.titre ?? '')
    setAuteur(s?.auteur ?? '')
    const all = await listTomes(serieId)
    setTomes(all)
    setNumero(String((all.at(-1)?.numero ?? 0) + 1))
    setSessions(new Map((await listSessions()).map((s) => [s.tomeId, s])))
  }, [serieId])

  useEffect(() => {
    load()
  }, [load])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    const n = Number(numero)
    if (!Number.isInteger(n) || n < 1) {
      setErreur('Le numéro doit être un entier positif.')
      return
    }
    try {
      await createTome(serieId, n, titre.trim())
      setTitre('')
      setErreur('')
      await load()
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  async function onRename(e: FormEvent) {
    e.preventDefault()
    await updateSerie(serieId, { titre: nouveauTitre.trim(), auteur: auteur.trim() || undefined })
    await load()
  }

  async function onDelete() {
    if (!serie) return
    const n = tomes.length
    let nbCaptures = 0
    for (const t of tomes) nbCaptures += await countCaptures(t.id)
    const detail =
      (n === 0 ? '' : `Ses ${pluriel(n, 'tome')}`) +
      (nbCaptures === 0 ? '' : ` et ${pluriel(nbCaptures, 'Capture')}`) +
      (n === 0 ? '' : ' partent avec elle.')
    const ok = await confirmer({
      titre: `Supprimer « ${serie.titre} » ?`,
      message: `${detail} Annulation possible pendant 10 secondes.`.trim(),
      action: 'Supprimer',
      danger: true,
    })
    if (!ok) return
    const snapshot = await deleteSerie(serieId)
    onDeleted(`Série « ${serie.titre} » supprimée`, snapshot, { kind: 'serie', serieId })
    navigate({ kind: 'home' })
  }

  if (!serie) return null

  const inchangee = nouveauTitre.trim() === serie.titre && auteur.trim() === (serie.auteur ?? '')

  return (
    <>
      <Retour label="Séries" onClick={() => navigate({ kind: 'home' })} />
      <TitreEcran sousTitre={serie.auteur}>{serie.titre}</TitreEcran>

      <section>
        <TitreSection n={1} aside={tomes.length > 0 ? tomes.length : undefined}>
          Tomes
        </TitreSection>
        {tomes.length > 0 && (
          <ul className="y-list">
            {tomes.map((t) => {
              const session = sessions.get(t.id)
              return (
                <li key={t.id}>
                  <button className="ligne-lien" onClick={() => navigate({ kind: 'session', tomeId: t.id })}>
                    <span className="y-grow">
                      <span>Tome {t.numero}</span>
                      {t.titre && <span className="secondaire">{t.titre}</span>}
                    </span>
                    {session?.etat === 'en_cours' && <span className="y-badge">En cours</span>}
                    {session && session.etat !== 'en_cours' && <span className="y-badge y-badge--ink">Terminée</span>}
                    <CaretRight weight="light" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <form onSubmit={onCreate} className="form-ligne">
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
          <button type="submit" className="y-btn y-btn--ink">
            Ajouter
          </button>
        </form>
        {erreur && <Erreur>{erreur}</Erreur>}
      </section>

      <LexiqueSection n={2} serie={serie} />

      <section>
        <TitreSection n={3}>Modifier la série</TitreSection>
        <form onSubmit={onRename} className="y-card formulaire">
          <label className="y-fieldset">
            <span className="y-label">Titre</span>
            <input className="y-field" value={nouveauTitre} onChange={(e) => setNouveauTitre(e.target.value)} />
          </label>
          <label className="y-fieldset">
            <span className="y-label">Auteur</span>
            <input className="y-field" value={auteur} onChange={(e) => setAuteur(e.target.value)} />
            <span className="y-hint">Repris dans l’EPUB.</span>
          </label>
          <div className="actions">
            <button type="submit" className="y-btn y-btn--ink" disabled={!nouveauTitre.trim() || inchangee}>
              Enregistrer
            </button>
            <button type="button" className="y-btn y-btn--danger" onClick={onDelete}>
              Supprimer la série
            </button>
          </div>
        </form>
      </section>
    </>
  )
}
