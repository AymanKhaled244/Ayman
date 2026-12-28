import { Suspense, lazy } from 'react'
import { HelperApp } from './helper/HelperApp'

const AdminApp = lazy(() => import('./admin/AdminApp').then((m) => ({ default: m.AdminApp })))
const Legal = lazy(() => import('./legal/Legal').then((m) => ({ default: m.Legal })))

export function App() {
  const path = location.pathname.replace(/\/+$/, '') || '/'
  // /admin war die Adresse bis Dezember 2026
  if (path === '/leitung' || path === '/admin') return <Suspense fallback={null}><AdminApp /></Suspense>
  if (path === '/impressum' || path === '/datenschutz') return <Suspense fallback={null}><Legal page={path.slice(1) as 'impressum' | 'datenschutz'} /></Suspense>
  return <HelperApp />
}
