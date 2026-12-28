import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadSite } from './lib/firebase'
import './styles/base.css'

void loadSite().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('/sw.js')
