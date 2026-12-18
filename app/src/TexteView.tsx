import { useState } from 'react'
import type { TexteBrut } from './db'
import { pluriel } from './format'
import { estSuspect, pageIllisible, type Connu, type Nettoyage } from './nettoyage'
import { Aide, Note } from './ui'

type Props = { rang: number; texte: TexteBrut; nettoyage?: Nettoyage; connu?: Connu }

export default function TexteView({ rang, texte, nettoyage, connu }: Props) {
  const [brut, setBrut] = useState(false)

  if (texte.ignoree) return <Aide>Page ignorée : exclue du texte et de l’EPUB.</Aide>
  if (!texte.texte) return <Aide>OCR vide.</Aide>

  // Paragraphs touching this Page, reduced to the part printed on it
  const paragraphes = (nettoyage?.paragraphes ?? [])
    .map((p, i) => ({ p, titre: nettoyage!.titres.has(i) }))
    .filter(({ p }) => p.some((s) => s.rang === rang))
    .map(({ p, titre }) => ({
      titre,
      texte: p
        .filter((s) => s.rang === rang)
        .map((s) => s.texte)
        .join(' '),
      suite: p[0].rang !== rang,
      continue: p[p.length - 1].rang !== rang,
    }))
  const folio = nettoyage?.folios.get(rang)
  const nbSuspects = connu
    ? paragraphes.reduce((n, p) => n + (p.texte.match(/[\p{L}\p{N}’'-]+/gu) ?? []).filter((t) => estSuspect(t, connu)).length, 0)
    : 0

  return (
    <>
      <div className="texte-entete">
        <span className="y-legende">
          {folio ? `Folio ${folio}` : 'Pas de folio'}
          {connu && !brut && ` · ${pluriel(nbSuspects, 'Mot suspect', 'Mots suspects')}`}
        </span>
        <button className="y-link" onClick={() => setBrut(!brut)}>
          {brut ? 'Texte nettoyé' : 'Texte brut'}
        </button>
      </div>
      {connu && pageIllisible(texte.texte, connu) && (
        <Note>Page probablement illisible (texte du verso vu par transparence) : à ignorer lors de la vérification.</Note>
      )}
      <div className="y-card texte">
        {brut || !nettoyage ? (
          <pre>{texte.texte}</pre>
        ) : (
          paragraphes.map((p, i) =>
            p.titre ? (
              <h3 key={i}>
                <Surligne texte={p.texte} connu={connu} />
              </h3>
            ) : (
              <p key={i}>
                {p.suite && <span className="suite">… </span>}
                <Surligne texte={p.texte} connu={connu} />
                {p.continue && <span className="suite"> …</span>}
              </p>
            ),
          )
        )}
      </div>
    </>
  )
}

function Surligne({ texte, connu }: { texte: string; connu?: Connu }) {
  if (!connu) return <>{texte}</>
  // Odd indexes are words, even ones the spaces and punctuation between them
  return (
    <>
      {texte.split(/([\p{L}\p{N}’'-]+)/u).map((part, i) =>
        i % 2 === 1 && estSuspect(part, connu) ? <mark key={i}>{part}</mark> : part,
      )}
    </>
  )
}
