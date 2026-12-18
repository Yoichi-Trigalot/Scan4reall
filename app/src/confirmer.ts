import { createContext, useContext } from 'react'

export type Demande = { titre: string; message?: string; action: string; danger?: boolean }
export type Confirmer = (d: Demande) => Promise<boolean>

export const ConfirmContext = createContext<Confirmer>(async () => false)

/** Asks a closed question in the design system's dialog (see ConfirmProvider in ui.tsx). */
export function useConfirmer() {
  return useContext(ConfirmContext)
}
