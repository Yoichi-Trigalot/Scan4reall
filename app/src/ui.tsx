import { ArrowRight, CaretLeft, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ConfirmContext, type Confirmer, type Demande } from './confirmer'

/** Building blocks of the Yoïchi design system (classes `y-*` from yoichi/bundle.css). */

export function Retour({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <nav className="app-bar">
      <button className="retour" onClick={onClick}>
        <CaretLeft weight="light" aria-hidden />
        <span>{label}</span>
      </button>
    </nav>
  )
}

export function TitreEcran({ children, sousTitre }: { children: ReactNode; sousTitre?: ReactNode }) {
  return (
    <header className="ecran-titre">
      <h1 className="titre-xl">{children}</h1>
      {sousTitre && <p className="secondaire y-muted">{sousTitre}</p>}
    </header>
  )
}

/** Section title: two-digit number in signal-text, legend in mono capitals. */
export function TitreSection({ n, children, aside }: { n: number; children: ReactNode; aside?: ReactNode }) {
  return (
    <h2 className="y-section y-legende">
      <span className="y-num">{String(n).padStart(2, '0')}</span>
      <span>{children}</span>
      {aside !== undefined && <span className="y-aside">{aside}</span>}
    </h2>
  )
}

export function Fleche() {
  return <ArrowRight weight="bold" className="y-btn__arrow" aria-hidden />
}

/** Information worth reading before acting: never colored, the icon and the words carry it. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="note">
      <Warning weight="light" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function Erreur({ children }: { children: ReactNode }) {
  return (
    <p className="y-hint y-hint--err" role="alert">
      {children}
    </p>
  )
}

export function Aide({ children }: { children: ReactNode }) {
  return <p className="y-hint">{children}</p>
}

// ---------- Confirmation dialog ----------

/** Replaces window.confirm with the design system's dialog; the action button repeats the verb. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [demande, setDemande] = useState<Demande & { resoudre: (ok: boolean) => void }>()
  const annulerRef = useRef<HTMLButtonElement>(null)

  const confirmer: Confirmer = (d) =>
    new Promise((resoudre) => {
      const declencheur = document.activeElement as HTMLElement | null
      setDemande({
        ...d,
        resoudre: (ok) => {
          setDemande(undefined)
          resoudre(ok)
          declencheur?.focus?.()
        },
      })
    })

  useEffect(() => {
    if (!demande) return
    annulerRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') demande.resoudre(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [demande])

  return (
    <ConfirmContext.Provider value={confirmer}>
      {children}
      {demande && (
        <div className="y-backdrop y-backdrop--center">
          <div className="y-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-titre">
            <h2 id="dialog-titre">{demande.titre}</h2>
            {demande.message && <p>{demande.message}</p>}
            <div className="y-sheet__foot">
              <button ref={annulerRef} className="y-btn y-btn--l" onClick={() => demande.resoudre(false)}>
                Annuler
              </button>
              <button
                className={`y-btn y-btn--l ${demande.danger ? 'y-btn--danger' : 'y-btn--ink'}`}
                onClick={() => demande.resoudre(true)}
              >
                {demande.action}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
