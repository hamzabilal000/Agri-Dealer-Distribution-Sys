import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import './index.css'

// The mouse wheel over a number box changes the number without anybody seeing it. In a shop that is a wrong price or quantity.
document.addEventListener('wheel', (e) => { if (e.target.type === 'number' && e.target === document.activeElement) e.target.blur() }, { passive: true })

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: { background: '#164228', color: '#fff', borderRadius: '12px', fontSize: '14px', fontWeight: 600, boxShadow: '0 10px 30px -8px rgba(0,0,0,0.35)' },
            success: { style: { background: '#16a34a' } },
            error: { style: { background: '#dc2626' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
