import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import CustomerAccountsPage from './CustomerAccountsPage.jsx'
import Login from './pages/Login.jsx'
import { hasActiveStoredSession, setReturnToPath } from './services/auth'

document.documentElement.lang = 'ar'
document.documentElement.dir = 'rtl'

const currentPath = `${window.location.pathname}${window.location.search}`
const isLoginPage = currentPath === '/login.html' || currentPath === '/login'
const hasSession = hasActiveStoredSession()

if (!hasSession && !isLoginPage) {
  setReturnToPath(currentPath)
}

function RoutedApp() {
  const shouldRedirectToLogin = !hasSession && !isLoginPage
  const shouldRedirectAwayFromLogin = hasSession && isLoginPage

  useEffect(() => {
    if (shouldRedirectToLogin) {
      window.location.replace('/login.html')
      return
    }

    if (shouldRedirectAwayFromLogin) {
      window.location.replace('/')
    }
  }, [])

  if (shouldRedirectToLogin || shouldRedirectAwayFromLogin) {
    return null
  }

  if (!hasSession) {
    return <Login />
  }

  return window.location.pathname.startsWith('/customers') ? <CustomerAccountsPage /> : <App />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RoutedApp />
  </StrictMode>,
)
