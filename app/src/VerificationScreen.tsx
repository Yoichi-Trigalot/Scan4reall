import { CaretDown, CaretRight, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import type { View } from './App'
import {
  addCorrection,
  ajouterAuLexique,
  deleteCorrection,
  getSerie,
  getTome,
  retirerDuLexique,
  type Serie,
  type Tome,
} from './db'
import { motPourLexique } from './nettoyage'
import { fusionner, suggererChapitres } from './chapitres'
import ChapitresSection from './ChapitresSection'
import EpubView from './EpubView'
import PageDetail from './PageDetail'
import RelectureSection from './RelectureSection'
import { pageName, texteValide } from './pages'
import { nombre, pluriel } from './format'
import { Aide, Retour, TitreEcran, TitreSection } from './ui'
import { useTexteTome } from './useTexteTome'
import { listerSuspects, nomPropreProbable, pagesARevoir, type MotSuspect, type Occurrence } from './verification'

type Props = { tomeId: string; navigate: (v: View) => void }

export default function VerificationScreen({ tomeId, navigate }: Props) {
  const [tome, setTome] = useState<Tome>()
  const [serie, setSerie] = useState<Serie>()

  useEffect(() => {
    ;(async () => {
      const t = await getTome(tomeId)
      if (!t) return
      setTome(t)
      setSerie(await getSerie(t.serieId))
    })()
  }, [tomeId])

  if (!tome || !serie) return null
  return <Verification tome={tome} serie={serie} navigate={navigate} />
}

// Long Tomes have hundreds of distinct suspects: show the frequent ones first, then on demand
const PAR_TRANCHE = 40

function Verification({ tome, serie, navigate }: { tome: Tome; serie: Serie; navigate: (v: View) => void }) {
  const { pages, textes, lexique, corrections, chapitres, connu, nettoyage, recharger } = useTexteTome(tome)
  const [detail, setDetail] = useState<number>()
  const [visibles, setVisibles] = useState(PAR_TRANCHE)
  // Suspects checked for bulk validation into the Lexique, by key
  const [selection, setSelection] = useState<Set<string>>(new Set())

  const vuesChapitres = useMemo(
    () => (nettoyage ? fusionner(suggererChapitres(nettoyage), chapitres) : []),
    [nettoyage, chapitres],
  )
  const suspects = useMemo(() => (nettoyage && connu ? listerSuspects(nettoyage, connu) : []), [nettoyage, connu])
  const aRevoir = useMemo(() => {
    if (!nettoyage || !connu) return []
    const pagesTexte = pages.flatMap((p) => {
      const t = textes.get(p.rang)
      return texteValide(t, p) ? [{ rang: p.rang, brut: t.texte, ignoree: !!t.ignoree }] : []
    })
    return pagesARevoir(pagesTexte, nettoyage, connu)
  }, [pages, textes, nettoyage, connu])

  const pageDetail = detail !== undefined ? pages.find((p) => p.rang === detail) : undefined
  const texteDetail = pageDetail && textes.get(pageDetail.rang)
  if (pageDetail && texteValide(texteDetail, pageDetail)) {
    const suivante = aRevoir.find((p) => p.rang > pageDetail.rang)
    return (
      <PageDetail
        tome={tome}
        page={pageDetail}
        texte={texteDetail}
        motifs={aRevoir.find((p) => p.rang === pageDetail.rang)?.motifs ?? []}
        nettoyage={nettoyage}
        connu={connu}
        onChange={recharger}
        onBack={() => setDetail(undefined)}
        onNext={suivante && (() => setDetail(suivante.rang))}
      />
    )
  }

  const nbOccurrences = suspects.reduce((n, s) => n + s.occurrences.length, 0)
  const nomsProbables = suspects.filter(nomPropreProbable)
  const selectionnes = suspects.filter((s) => selection.has(s.cle))

  async function validerSelection() {
    await ajouterAuLexique(serie.id, selectionnes.map((s) => motPourLexique(s.forme)))
    setSelection(new Set())
    await recharger()
  }

  const nbConfirmes = vuesChapitres.filter((v) => v.statut === 'confirme').length

  return (
    <>
      <Retour label={`Tome ${tome.numero}`} onClick={() => navigate({ kind: 'session', tomeId: tome.id })} />
      <TitreEcran sousTitre={`${serie.titre} · Tome ${tome.numero}`}>Vérification</TitreEcran>

      <div className="y-tiles">
        {connu ? (
          <>
            <div className="y-tile">
              <b>{nombre(suspects.length)}</b>
              <span className="y-legende">Mots suspects</span>
            </div>
            <div className="y-tile">
              <b>{nombre(aRevoir.length)}</b>
              <span className="y-legende">À revoir</span>
            </div>
            <div className="y-tile">
              <b>{nombre(nbConfirmes)}</b>
              <span className="y-legende">Chapitres</span>
            </div>
          </>
        ) : (
          [0, 1, 2].map((i) => (
            <div key={i} className="y-tile" aria-hidden>
              <span className="y-skel y-skel--num" />
              <span className="y-skel y-skel--text" style={{ width: '70%' }} />
            </div>
          ))
        )}
      </div>
      {!connu && <Aide>Chargement du dictionnaire…</Aide>}

      <section>
        <TitreSection n={1} aside={pluriel(nbOccurrences, 'occurrence')}>
          Mots suspects
        </TitreSection>
        {suspects.length === 0 && connu && <Aide>Aucun Mot suspect.</Aide>}
        {suspects.length > 0 && (nomsProbables.length > 0 || selectionnes.length > 0) && (
          <div className="selection">
            {nomsProbables.length > 0 && (
              <button
                className="y-link"
                onClick={() => setSelection(new Set([...selection, ...nomsProbables.map((s) => s.cle)]))}
              >
                Cocher les noms propres probables ({nomsProbables.length})
              </button>
            )}
            {selectionnes.length > 0 && (
              <>
                <button className="y-btn y-btn--ink" onClick={validerSelection}>
                  Valider la sélection ({selectionnes.length})
                </button>
                <button className="y-link" onClick={() => setSelection(new Set())}>
                  Tout décocher
                </button>
              </>
            )}
          </div>
        )}
        {suspects.length > 0 && (
          <ul className="y-list">
            {suspects.slice(0, visibles).map((s) => (
              <SuspectItem
                key={s.cle}
                suspect={s}
                tomeNumero={tome.numero}
                coche={selection.has(s.cle)}
                onCocher={() => {
                  const suivante = new Set(selection)
                  if (!suivante.delete(s.cle)) suivante.add(s.cle)
                  setSelection(suivante)
                }}
                onValider={async () => {
                  await ajouterAuLexique(serie.id, [motPourLexique(s.forme)])
                  await recharger()
                }}
                onCorriger={async (vers, o) => {
                  // Suspects are grouped case-insensitively: everywhere means every spelling (Ikeda, IKEDA)
                  for (const de of o ? [o.forme] : s.formes) await addCorrection({ tomeId: tome.id, de, vers, rang: o?.rang })
                  await recharger()
                }}
                onPage={setDetail}
              />
            ))}
          </ul>
        )}
        {suspects.length > visibles && (
          <div className="actions">
            <button className="y-link" onClick={() => setVisibles(visibles + PAR_TRANCHE)}>
              Voir les {Math.min(PAR_TRANCHE, suspects.length - visibles)} suivants
            </button>
          </div>
        )}
      </section>

      <ChapitresSection n={2} tome={tome} vues={vuesChapitres} onPage={setDetail} onChange={recharger} />

      <section>
        <TitreSection n={3} aside={aRevoir.length > 0 ? aRevoir.length : undefined}>
          Pages à revoir
        </TitreSection>
        {aRevoir.length === 0 && connu && <Aide>Rien à revoir.</Aide>}
        {aRevoir.length > 0 && (
          <ul className="y-list">
            {aRevoir.map((p) => (
              <li key={p.rang}>
                <button className="ligne-lien" onClick={() => setDetail(p.rang)}>
                  <span className="y-grow">
                    <span className="code">{pageName(tome.numero, p.rang)}</span>
                    <span className="secondaire">
                      {p.motifs
                        .map((m) => (m === 'suspects' ? pluriel(p.nbSuspects, 'suspect') : m))
                        .join(' · ')}
                    </span>
                  </span>
                  <CaretRight weight="light" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RelectureSection
        n={4}
        serie={serie}
        tome={tome}
        pages={pages}
        textes={textes}
        nettoyage={nettoyage}
        lexique={lexique}
        corrections={corrections}
        suspects={suspects}
        aRevoir={aRevoir}
        onChange={recharger}
      />

      <EpubView
        n={5}
        serie={serie}
        tome={tome}
        nettoyage={nettoyage}
        chapitres={vuesChapitres}
        nbARevoir={aRevoir.length}
      />

      <section>
        <TitreSection n={6}>Lexique et Corrections</TitreSection>
        <details className="y-card repli">
          <summary>
            Lexique de la série
            <span className="y-meta">{nombre(lexique.size)}</span>
            <CaretDown weight="light" aria-hidden />
          </summary>
          <div className="repli-corps">
            {lexique.size === 0 && <Aide>Aucun mot validé.</Aide>}
            <ul className="mots">
              {[...lexique].sort().map((m) => (
                <li key={m}>
                  <span>{m}</span>
                  <button
                    className="y-btn y-btn--icon"
                    aria-label={`Retirer ${m} du Lexique`}
                    onClick={async () => {
                      await retirerDuLexique(serie.id, m)
                      await recharger()
                    }}
                  >
                    <X weight="light" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>

        <details className="y-card repli">
          <summary>
            Corrections du tome
            <span className="y-meta">{nombre(corrections.length)}</span>
            <CaretDown weight="light" aria-hidden />
          </summary>
          <div className="repli-corps">
            {corrections.length === 0 && <Aide>Aucune Correction.</Aide>}
            <ul className="mots">
              {corrections.map((c) => (
                <li key={c.id}>
                  <span>
                    {c.de} → {c.vers}
                    {c.rang !== undefined && <span className="y-meta"> · {pageName(tome.numero, c.rang)}</span>}
                  </span>
                  <button
                    className="y-btn y-btn--icon"
                    aria-label={`Supprimer la correction ${c.de} → ${c.vers}`}
                    onClick={async () => {
                      await deleteCorrection(c.id)
                      await recharger()
                    }}
                  >
                    <X weight="light" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      </section>
    </>
  )
}

type ItemProps = {
  suspect: MotSuspect
  tomeNumero: number
  coche: boolean
  onCocher: () => void
  onValider: () => void
  onCorriger: (vers: string, occurrence?: Occurrence) => void
  onPage: (rang: number) => void
}

function SuspectItem({ suspect, tomeNumero, coche, onCocher, onValider, onCorriger, onPage }: ItemProps) {
  const [ouvert, setOuvert] = useState(false)
  // Correction being typed: for the whole Tome (rang undefined) or for one occurrence's Page
  const [correction, setCorrection] = useState<{ vers: string; rang?: number }>()

  const formulaire = (o?: Occurrence) =>
    correction && correction.rang === o?.rang ? (
      <form
        className="form-ligne"
        onSubmit={(e) => {
          e.preventDefault()
          if (correction.vers.trim() && correction.vers !== (o?.forme ?? suspect.forme)) onCorriger(correction.vers.trim(), o)
          setCorrection(undefined)
        }}
      >
        <label className="y-fieldset">
          <span className="y-label">{o === undefined ? 'Remplacer partout par' : 'Remplacer sur cette Page par'}</span>
          <input
            className="y-field"
            autoFocus
            value={correction.vers}
            onChange={(e) => setCorrection({ vers: e.target.value, rang: o?.rang })}
          />
        </label>
        <button type="submit" className="y-btn y-btn--ink">
          Corriger
        </button>
        <button type="button" className="y-btn y-btn--icon" aria-label="Fermer" onClick={() => setCorrection(undefined)}>
          <X weight="light" />
        </button>
      </form>
    ) : null

  return (
    <li className="suspect">
      <div className="suspect-ligne">
        <input type="checkbox" className="y-check" checked={coche} onChange={onCocher} aria-label={`Cocher ${suspect.forme}`} />
        <button className="suspect-mot" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
          <mark>{suspect.forme}</mark>
          <span className="y-meta">×{suspect.occurrences.length}</span>
        </button>
        <button className="y-link" onClick={onValider}>
          Valider
        </button>
        <button className="y-link" onClick={() => setCorrection({ vers: suspect.forme })}>
          Corriger
        </button>
      </div>
      {formulaire(undefined)}
      {ouvert && (
        <ul className="occurrences">
          {suspect.occurrences.map((o, i) => (
            <li key={i}>
              <p className="secondaire">{o.contexte}</p>
              <div className="actions">
                <button className="y-link code" onClick={() => onPage(o.rang)}>
                  {pageName(tomeNumero, o.rang)}
                </button>
                <button className="y-link" onClick={() => setCorrection({ vers: o.forme, rang: o.rang })}>
                  Corriger ici
                </button>
              </div>
              {formulaire(o)}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
