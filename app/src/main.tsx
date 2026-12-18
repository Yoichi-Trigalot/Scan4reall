import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ConfirmProvider } from './ui'

// The theme follows the phone's setting, live: the tokens switch on data-theme
const sombre = window.matchMedia('(prefers-color-scheme: dark)')
function appliquerTheme() {
  const theme = sombre.matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#161614' : '#f6f5f1')
}
appliquerTheme()
sombre.addEventListener('change', appliquerTheme)

// Asks the browser not to evict IndexedDB under storage pressure: Captures and the Lexique live
// only there. Best effort, the browser may refuse; the Lexique backup covers that case.
navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfirmProvider>
      <App />
    </ConfirmProvider>
  </StrictMode>,
)
