import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { missingConfig } from './firebase'
import { AuthProvider } from './AuthContext'
import { StudioProvider } from './StudioContext'
import { SetupError } from './components/ui'
import App from './App'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {missingConfig.length ? (
      <SetupError missing={missingConfig} />
    ) : (
      <BrowserRouter>
        <AuthProvider>
          <StudioProvider>
            <App />
          </StudioProvider>
        </AuthProvider>
      </BrowserRouter>
    )}
  </StrictMode>
)