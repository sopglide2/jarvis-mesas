import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'lenis/dist/lenis.css'
import './index.css'
import App from './App.jsx'
import SmoothScroll from '@/providers/SmoothScroll.jsx'
import AuthProvider from '@/providers/AuthProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SmoothScroll>
      <AuthProvider>
        <App />
      </AuthProvider>
    </SmoothScroll>
  </StrictMode>,
)
