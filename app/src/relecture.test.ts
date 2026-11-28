import { describe, expect, it } from 'vitest'
import type { Capture, Correction, TexteBrut, Tome } from './db'
import { pagesOf } from './pages'
import { appliquerResultat, resultatDepuisJson } from './relecture'

const tome: Tome = { id: 't', serieId: 's', numero: 1, titre: '' }
const capture = { id: 'c1', tomeId: 't', ordre: 1 } as Capture
const pages = pagesOf([capture])
const texte = (rang: number, t: string, extra: Partial<TexteBrut> = {}): TexteBrut => ({
  tomeId: 't',
  rang,
  captureId: 'c1',
  cote: rang === 1 ? 'gauche' : 'droite',
  texte: t,
  importeLe: 0,
  ...extra,
})
const resultat = (r: object) => JSON.stringify({ format: 'scan4reall-resultat', version: 1, tome: 1, ...r })

describe('resultatDepuisJson', () => {
  it('rejects another file or another Tome', () => {
    expect(() => resultatDepuisJson('pas du json', tome)).toThrow()
    expect(() => resultatDepuisJson('{"format":"scan4reall-lexique"}', tome)).toThrow()
    expect(() => resultatDepuisJson(resultat({ tome: 2 }), tome)).toThrow(/tome 2/)
    expect(() => resultatDepuisJson(resultat({ corrections: [{ de: 'a' }] }), tome)).toThrow()
  })
})

describe('appliquerResultat', () => {
  const textes = new Map([
    [1, texte(1, 'un oeste')],
    [2, texte(2, 'corrigé à la main', { texteOcr: 'corrigc a la main' })],
  ])
  const existantes: Correction[] = [{ id: 'x', tomeId: 't', de: 'Gakkai', vers: 'Gakkaï' }]

  it('merges words, new Corrections and retranscribed Pages, keeping the OCR original', () => {
    const r = resultatDepuisJson(
      resultat({
        lexique: ['Ikeda'],
        corrections: [
          { de: 'oeste', vers: 'geste', rang: 1 },
          { de: 'Gakkai', vers: 'Gakkaï' },
        ],
        textes: [
          { rang: 1, captureId: 'c1', texte: 'un geste' },
          { rang: 2, captureId: 'c1', texte: 'corrigé à la main, relu' },
        ],
      }),
      tome,
    )
    const a = appliquerResultat(r, tome, pages, textes, existantes)
    expect(a.mots).toEqual(['ikeda'])
    expect(a.corrections).toEqual([{ tomeId: 't', de: 'oeste', vers: 'geste', rang: 1 }])
    // A hand-edited Page keeps its first OCR original, not the hand edit
    expect(a.textes.map((t) => [t.texte, t.texteOcr])).toEqual([
      ['un geste', 'un oeste'],
      ['corrigé à la main, relu', 'corrigc a la main'],
    ])
    expect(a.rapport).toEqual({ mots: 1, corrections: 1, textes: 2, rejetes: 0 })
  })

  it('refuses a Page whose Rang no longer points to the exported Capture', () => {
    const r = resultatDepuisJson(
      resultat({
        textes: [{ rang: 1, captureId: 'autre', texte: 'x' }],
        corrections: [{ de: 'a', vers: 'b', rang: 99 }],
      }),
      tome,
    )
    const a = appliquerResultat(r, tome, pages, textes, existantes)
    expect(a.textes).toEqual([])
    expect(a.corrections).toEqual([])
    expect(a.rapport.rejetes).toBe(2)
  })
})
