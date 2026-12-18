import { Books, CaretRight } from '@phosphor-icons/react'
import { useEffect, useState, type FormEvent } from 'react'
import type { View } from './App'
import {
  countCaptures,
  createSerie,
  getTome,
  listSeries,
  listSessions,
  listTomes,
  type Serie,
  type Tome,
} from './db'
import { dateLegende, nombre, pluriel } from './format'
import { Fleche, TitreSection } from './ui'

type EnCours = { tome: Tome; serie: Serie }

export default function Home({ navigate }: { navigate: (v: View) => void }) {
  const [series, setSeries] = useState<Serie[]>([])
  const [nbTomes, setNbTomes] = useState<Map<string, number>>(new Map())
  const [enCours, setEnCours] = useState<EnCours[]>([])
  const [nbCaptures, setNbCaptures] = useState(0)
  const [titre, setTitre] = useState('')

  async function load() {
    const all = await listSeries()
    setSeries(all)
    setNbTomes(new Map(await Promise.all(all.map(async (s) => [s.id, (await listTomes(s.id)).length] as const))))
    const sessions = (await listSessions())
      .filter((s) => s.etat === 'en_cours')
      .sort((a, b) => b.majLe - a.majLe)
    const items: EnCours[] = []
    for (const s of sessions) {
      const tome = await getTome(s.tomeId)
      const serie = tome && all.find((x) => x.id === tome.serieId)
      if (tome && serie) items.push({ tome, serie })
    }
    setEnCours(items)
    if (items[0]) setNbCaptures(await countCaptures(items[0].tome.id))
  }

  useEffect(() => {
    load()
  }, [])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!titre.trim()) return
    const serie = await createSerie(titre.trim())
    navigate({ kind: 'serie', serieId: serie.id })
  }

  const [courant, ...autres] = enCours
  let n = 0

  return (
    <>
      <header className="ecran-titre">
        <p className="y-legende">{dateLegende()}</p>
        <h1 className="titre-xl">Scan4reall</h1>
      </header>

      {courant && (
        <section>
          <div className="y-card y-card--hero y-card--ink hero">
            <p className="y-legende y-legende--live">Session en cours · {courant.serie.titre}</p>
            <p className="titre">
              Tome {courant.tome.numero}
              {courant.tome.titre && <span className="y-muted"> · {courant.tome.titre}</span>}
            </p>
            <div className="y-big">
              <b>{nombre(nbCaptures)}</b>
              <span>{nbCaptures > 1 ? 'Captures' : 'Capture'}</span>
            </div>
          </div>
          <button
            className="y-btn y-btn--primary y-btn--wide"
            onClick={() => navigate({ kind: 'session', tomeId: courant.tome.id })}
          >
            Reprendre <Fleche />
          </button>
        </section>
      )}

      {autres.length > 0 && (
        <section>
          <TitreSection n={++n} aside={autres.length}>
            Autres sessions en cours
          </TitreSection>
          <ul className="y-list">
            {autres.map(({ tome, serie }) => (
              <li key={tome.id}>
                <button className="ligne-lien" onClick={() => navigate({ kind: 'session', tomeId: tome.id })}>
                  <span className="y-grow">
                    <span>Tome {tome.numero}</span>
                    <span className="secondaire">{serie.titre}</span>
                  </span>
                  <CaretRight weight="light" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <TitreSection n={++n} aside={series.length > 0 ? series.length : undefined}>
          Séries
        </TitreSection>
        {series.length === 0 ? (
          <div className="y-card">
            <div className="y-empty">
              <Books weight="light" aria-hidden />
              <h3>Aucune série</h3>
              <p>Les séries apparaîtront ici, avec leurs tomes et leurs sessions de scan.</p>
            </div>
          </div>
        ) : (
          <ul className="y-list">
            {series.map((s) => (
              <li key={s.id}>
                <button className="ligne-lien" onClick={() => navigate({ kind: 'serie', serieId: s.id })}>
                  <span className="y-grow">
                    <span>{s.titre}</span>
                    {s.auteur && <span className="secondaire">{s.auteur}</span>}
                  </span>
                  <span className="y-meta">{pluriel(nbTomes.get(s.id) ?? 0, 'tome')}</span>
                  <CaretRight weight="light" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={onCreate} className="form-ligne">
          <label className="y-fieldset">
            <span className="y-label">Nouvelle série</span>
            <input className="y-field" value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Titre" />
          </label>
          <button type="submit" className="y-btn y-btn--ink" disabled={!titre.trim()}>
            Créer
          </button>
        </form>
      </section>
    </>
  )
}
