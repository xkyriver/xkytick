import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
}

// Older iPhones: the pinch gesture has its own event.
document.addEventListener('gesturestart', (e) => e.preventDefault())

export default mount(App, { target: document.getElementById('app')! })
