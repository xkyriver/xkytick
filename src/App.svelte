<script lang="ts">
  import { onMount } from 'svelte'
  import { app, loadMe, refresh, startSync, stopSync } from './lib/store.svelte'
  import { startTicking } from './lib/clock.svelte'
  import { i18n, t } from './lib/i18n/index.svelte'
  import { flushTaps } from './lib/taps'
  import { syncPush } from './lib/device'
  import { watchUpdates } from './lib/update.svelte'
  import Start from './ui/Start.svelte'
  import UpdateBanner from './ui/UpdateBanner.svelte'
  import Loading from './ui/shared/Loading.svelte'
  import Pending from './ui/Pending.svelte'
  import ChildApp from './ui/child/ChildApp.svelte'
  import ParentApp from './ui/parent/ParentApp.svelte'

  // Starting needs to know who this device is. If the server cannot be reached
  // (no network yet, a 5xx), the app says so and tries again: when the network
  // returns, on focus, and with a growing delay. It never shows the sign-in
  // screen for a session it could not check (review-01 F1).
  let booting = false
  let wait = 2000
  let timer: ReturnType<typeof setTimeout> | null = null
  async function boot(): Promise<void> {
    if (booting || app.booted) return
    booting = true
    if (timer) clearTimeout(timer)
    timer = null
    try {
      if ((await loadMe()) === 'unknown') {
        app.bootRetry = true
        timer = setTimeout(boot, wait)
        wait = Math.min(30_000, wait * 2)
        return
      }
      app.bootRetry = false
      if (app.me?.role) {
        await refresh()
        startSync()
        void flushTaps()
        void syncPush()
      }
      app.booted = true
    } finally {
      booting = false
    }
  }
  const retryNow = () => {
    if (!app.booted && document.visibilityState === 'visible') void boot()
  }

  onMount(() => {
    document.documentElement.lang = i18n.lang
    startTicking()
    window.addEventListener('online', retryNow)
    window.addEventListener('focus', retryNow)
    document.addEventListener('visibilitychange', retryNow)
    void boot()
    const unwatch = watchUpdates()
    return () => {
      unwatch()
      window.removeEventListener('online', retryNow)
      window.removeEventListener('focus', retryNow)
      document.removeEventListener('visibilitychange', retryNow)
      if (timer) clearTimeout(timer)
      stopSync()
    }
  })

  // After pairing or signing in, start syncing.
  export async function signedIn(): Promise<void> {
    await loadMe()
    if (app.me?.role) {
      await refresh()
      startSync()
    }
  }
</script>

{#if __APP_QA__}<p class="banner small" style="margin: 0; border-radius: 0; text-align: center">{t('QA: test environment, fictional data only')}</p>{/if}
<UpdateBanner />
<div class="turn"><p><span aria-hidden="true">📱</span>{t('Turn the phone upright')}</p></div>
{#if !app.booted && app.bootRetry}
  <main class="page">
    <p role="status">{t('Cannot reach the server right now. Trying again…')}</p>
    <button onclick={() => boot()}>{t('Try again')}</button>
  </main>
{:else if !app.booted}
  <main class="page"><Loading /></main>
{:else if !app.me?.role}
  <Start onSignedIn={signedIn} />
{:else if app.me.role === 'child' && (app.state?.role === 'child' ? app.state.pending : app.me.pending)}
  <Pending />
{:else if app.state?.role === 'child'}
  <ChildApp />
{:else if app.state?.role === 'parent'}
  <ParentApp />
{:else}
  <main class="page">
    {#if !app.online}<p role="status">{t('No connection. Trying again…')}</p>
    {:else if app.error}<p role="status">{t('Cannot reach the server right now. Trying again…')}</p>
    {:else}<Loading />{/if}
    <button onclick={() => refresh()}>{t('Try again')}</button>
  </main>
{/if}

<style>
  /* The manifest keeps an installed Android app upright. iPhone gives web apps no
     way to do it, so a phone on its side gets this instead of a broken layout.
     The minimum width leaves out an upright phone with its keyboard open. */
  .turn {
    display: none;
  }
  @media (orientation: landscape) and (max-height: 500px) and (min-width: 540px) and (pointer: coarse) {
    .turn {
      display: grid;
      place-items: center;
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: var(--bg);
      text-align: center;
      font-size: 1.4rem;
      font-weight: 700;
    }
    .turn span {
      display: block;
      font-size: 3rem;
    }
  }
</style>
