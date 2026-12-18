import { useState } from 'react'
import type { Tome } from './db'
import { pluriel } from './format'
import { pageFile, pageName, type Page } from './pages'
import { Aide, Erreur, TitreSection } from './ui'

// ~75 MB of JPEG per batch: a whole Tome (~450 MB) at once risks Safari running out of memory.
// Batches are safe because the PWA matches OCR text to Pages by marker, not by file.
const LOT_SIZE = 50

type Props = { n: number; tome: Tome; pages: Page[] }

type Prepared = { lot: number; files: File[] }

export default function ExportView({ n, tome, pages }: Props) {
  const [prepared, setPrepared] = useState<Prepared>()
  const [progress, setProgress] = useState('')
  const [shared, setShared] = useState<Set<number>>(new Set())
  const [error, setError] = useState('')
  // Off by default: on real Captures the filter made Apple's OCR silently drop lines, whereas
  // raw show-through only yields visible gibberish that the cleaning rules flag (OCR bench)
  const [nettoyer, setNettoyer] = useState(false)

  const lots = Array.from({ length: Math.ceil(pages.length / LOT_SIZE) }, (_, i) =>
    pages.slice(i * LOT_SIZE, (i + 1) * LOT_SIZE),
  )

  async function prepare(lot: number) {
    setError('')
    setPrepared(undefined)
    const files: File[] = []
    try {
      for (const [i, page] of lots[lot].entries()) {
        setProgress(`Préparation ${i + 1} / ${lots[lot].length}`)
        files.push(await pageFile(page, tome.numero, nettoyer))
      }
      setPrepared({ lot, files })
    } catch (err) {
      setError(`Préparation échouée : ${(err as Error).message}`)
    } finally {
      setProgress('')
    }
  }

  // Must run straight from a tap: iOS only opens the share sheet on a fresh user gesture
  async function share() {
    if (!prepared) return
    const { lot, files } = prepared
    if (!navigator.canShare?.({ files })) {
      setError('Le partage de fichiers n’est pas disponible sur cet appareil.')
      return
    }
    try {
      await navigator.share({ files })
      setShared((s) => new Set(s).add(lot))
      // Frees the JPEGs: the next batch needs the memory
      setPrepared(undefined)
    } catch (err) {
      // AbortError: share sheet dismissed, the batch stays ready
      if ((err as Error).name !== 'AbortError') setError(`Partage échoué : ${(err as Error).message}`)
    }
  }

  return (
    <section>
      <TitreSection n={n} aside={lots.length > 1 ? pluriel(lots.length, 'lot') : undefined}>
        Envoyer au raccourci OCR
      </TitreSection>
      <ul className="y-list">
        <li className="y-row">
          <label className="y-grow" htmlFor="nettoyer-transparence">
            Nettoyer la transparence
          </label>
          <input
            id="nettoyer-transparence"
            type="checkbox"
            className="y-switch"
            checked={nettoyer}
            onChange={(e) => {
              setNettoyer(e.target.checked)
              setPrepared(undefined)
            }}
          />
        </li>
        {lots.map((lot, i) => {
          const first = pageName(tome.numero, lot[0].rang)
          const last = pageName(tome.numero, lot.at(-1)!.rang)
          const isPrepared = prepared?.lot === i
          return (
            <li key={i} className="y-row">
              <span className="y-grow">
                {lots.length > 1 && <span>Lot {i + 1} </span>}
                <span className="y-meta">
                  {first} → {last}
                </span>
              </span>
              {shared.has(i) && !isPrepared && <span className="y-badge y-badge--ink">Envoyé</span>}
              {isPrepared ? (
                <button className="y-btn y-btn--ink" onClick={share}>
                  Partager
                </button>
              ) : (
                <button className="y-btn" onClick={() => prepare(i)} disabled={!!progress}>
                  {shared.has(i) ? 'Refaire' : 'Préparer'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {progress && <Aide>{progress}</Aide>}
      {prepared && <Aide>{pluriel(prepared.files.length, 'Page prête', 'Pages prêtes')} : Partager, puis choisir le raccourci.</Aide>}
      {error && <Erreur>{error}</Erreur>}
    </section>
  )
}
