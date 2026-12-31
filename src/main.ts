import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { appearance, showAppearance } from './lib/appearance.svelte'
import { noteProblem } from './lib/report'

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
}

addEventListener('error', (e) => noteProblem(e.error))
addEventListener('unhandledrejection', (e) => noteProblem(e.reason))

// Before the first screen, so it does not change colour once open.
showAppearance(appearance.choice)

// Older iPhones: the pinch gesture has its own event.
document.addEventListener('gesturestart', (e) => e.preventDefault())

export default mount(App, { target: document.getElementById('app')! })
