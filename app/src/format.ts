/** French number with a decimal comma. */
export function nombre(n: number, decimales = 0) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
}

/** Narrow no-break space before units: « 512 Ko », « 7 h 10 ». */
export const FINE = '\u202f'

export function pluriel(n: number, mot: string, motPluriel = `${mot}s`) {
  return `${nombre(n)} ${n > 1 ? motPluriel : mot}`
}

/** Date legend placed in the year: « mer. 16 décembre · S51 · J3 » (capitals come from the style). */
export function dateLegende(d = new Date()) {
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
  // ISO week: the Thursday of the current week decides the year
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const j = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - j)
  const semaine = Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7)
  return `${jour} · S${semaine} · J${j}`
}
