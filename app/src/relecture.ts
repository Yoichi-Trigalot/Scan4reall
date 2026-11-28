// Review by Claude, outside the PWA (docs/relecture-claude.md): the PWA exports a Tome's text, Claude
// compares it with the Page photos and returns decisions. Nothing is rewritten in place: words go to
// the Lexique, fixes become Corrections, retranscribed Pages are stored as hand edits (undoable).
import type { Correction, TexteBrut, Tome } from './db'
import { motPourLexique, type Nettoyage } from './nettoyage'
import { pageName, texteValide, type Page } from './pages'
import type { MotSuspect, PageARevoir } from './verification'

const FORMAT_EXPORT = 'scan4reall-relecture'
const FORMAT_RESULTAT = 'scan4reall-resultat'
// Enough context to tell a name from an OCR error, without bloating the file for frequent words
const CONTEXTES_MAX = 5

type Entrees = {
  serie: string
  tome: Tome
  pages: Page[]
  textes: Map<number, TexteBrut>
  nettoyage: Nettoyage
  lexique: Set<string>
  corrections: Correction[]
  suspects: MotSuspect[]
  aRevoir: PageARevoir[]
}

export function relectureVersJson(e: Entrees): string {
  const motifs = new Map(e.aRevoir.map((p) => [p.rang, p.motifs]))
  const pages = e.pages.flatMap((p) => {
    const t = e.textes.get(p.rang)
    if (!texteValide(t, p)) return []
    // Cleaned text of this Page only: the part of each paragraph printed on it
    const nettoye = e.nettoyage.paragraphes
      .map((para) => para.filter((s) => s.rang === p.rang).map((s) => s.texte).join(' '))
      .filter(Boolean)
      .join('\n\n')
    return [
      {
        nom: pageName(e.tome.numero, p.rang),
        rang: p.rang,
        captureId: t.captureId,
        ignoree: !!t.ignoree,
        editeeALaMain: t.texteOcr !== undefined,
        folio: e.nettoyage.folios.get(p.rang),
        aRevoir: motifs.get(p.rang) ?? [],
        brut: t.texte,
        nettoye,
      },
    ]
  })
  return JSON.stringify(
    {
      format: FORMAT_EXPORT,
      version: 1,
      serie: e.serie,
      tome: e.tome.numero,
      lexique: [...e.lexique].sort(),
      corrections: e.corrections.map(({ de, vers, rang }) => ({ de, vers, rang })),
      suspects: e.suspects.map((s) => ({
        forme: s.forme,
        formes: s.formes,
        occurrences: s.occurrences.length,
        contextes: s.occurrences.slice(0, CONTEXTES_MAX).map(({ rang, contexte }) => ({ rang, contexte })),
      })),
      pages,
    },
    null,
    2,
  )
}

type Resultat = {
  lexique: string[]
  corrections: { de: string; vers: string; rang?: number }[]
  textes: { rang: number; captureId: string; texte: string }[]
}

const estChaine = (x: unknown): x is string => typeof x === 'string'

/** Claude's result file; throws on anything that isn't one. */
export function resultatDepuisJson(contenu: string, tome: Tome): Resultat {
  let data: unknown
  try {
    data = JSON.parse(contenu)
  } catch {
    throw new Error('Ce fichier n’est pas un résultat de relecture (JSON illisible).')
  }
  const d = data as Record<string, unknown>
  if (d.format !== FORMAT_RESULTAT) throw new Error('Ce fichier n’est pas un résultat de relecture Scan4reall.')
  if (d.tome !== tome.numero) throw new Error(`Ce résultat est celui du tome ${String(d.tome)}, pas du tome ${tome.numero}.`)
  const lexique = d.lexique ?? []
  const corrections = d.corrections ?? []
  const textes = d.textes ?? []
  if (
    !Array.isArray(lexique) ||
    !lexique.every(estChaine) ||
    !Array.isArray(corrections) ||
    !corrections.every(
      (c) => estChaine(c?.de) && estChaine(c?.vers) && (c.rang === undefined || typeof c.rang === 'number'),
    ) ||
    !Array.isArray(textes) ||
    !textes.every((t) => typeof t?.rang === 'number' && estChaine(t?.captureId) && estChaine(t?.texte))
  ) {
    throw new Error('Résultat de relecture mal formé : lexique, corrections ou textes invalides.')
  }
  return { lexique, corrections, textes }
}

export type RapportRelecture = { mots: number; corrections: number; textes: number; rejetes: number }

/**
 * What a result adds to the Tome, merged: nothing existing is removed. A retranscribed Page keeps the
 * OCR's original for undo, and is refused if its Rang no longer points to the exported Capture.
 */
export function appliquerResultat(
  r: Resultat,
  tome: Tome,
  pages: Page[],
  textes: Map<number, TexteBrut>,
  existantes: Correction[],
) {
  const rapport: RapportRelecture = { mots: 0, corrections: 0, textes: 0, rejetes: 0 }
  const parRang = new Map(pages.map((p) => [p.rang, p]))

  const mots = r.lexique.map((m) => motPourLexique(m.trim())).filter(Boolean)
  rapport.mots = mots.length

  const dejaLa = new Set(existantes.map((c) => `${c.de}|${c.vers}|${c.rang ?? ''}`))
  const corrections: Omit<Correction, 'id'>[] = []
  for (const c of r.corrections) {
    const de = c.de.trim()
    const vers = c.vers.trim()
    if (!de || !vers || de === vers || (c.rang !== undefined && !parRang.has(c.rang))) {
      rapport.rejetes++
      continue
    }
    const cle = `${de}|${vers}|${c.rang ?? ''}`
    if (dejaLa.has(cle)) continue
    dejaLa.add(cle)
    corrections.push({ tomeId: tome.id, de, vers, rang: c.rang })
  }
  rapport.corrections = corrections.length

  const nouveaux: TexteBrut[] = []
  for (const t of r.textes) {
    const page = parRang.get(t.rang)
    const existant = textes.get(t.rang)
    if (!page || !texteValide(existant, page) || existant.captureId !== t.captureId) {
      rapport.rejetes++
      continue
    }
    if (existant.texte === t.texte) continue
    nouveaux.push({ ...existant, texte: t.texte, texteOcr: existant.texteOcr ?? existant.texte })
  }
  rapport.textes = nouveaux.length

  return { mots, corrections, textes: nouveaux, rapport }
}
