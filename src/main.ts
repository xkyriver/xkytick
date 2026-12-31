import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { noteProblem } from './lib/report'

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
}

addEventListener('error', (e) => noteProblem(e.error))
addEventListener('unhandledrejection', (e) => noteProblem(e.reason))

// Older iPhones: the pinch gesture has its own event.
document.addEventListener('gesturestart', (e) => e.preventDefault())

export default mount(App, { target: document.getElementById('app')! })
