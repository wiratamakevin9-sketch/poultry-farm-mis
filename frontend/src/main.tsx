import '@fontsource-variable/plus-jakarta-sans'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { applyTextSize, loadTextSize } from './lib/textSize'
import './index.css'
import App from './App.tsx'

// Apply user's preferred text size before first paint.
applyTextSize(loadTextSize())

// Cache the app shell so it opens offline; new versions install automatically.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
