<script lang="ts">
  import { onMount } from 'svelte'
  import { app, loadMe, refresh, startSync, stopSync } from './lib/store.svelte'
  import { startTicking } from './lib/clock.svelte'
  import { i18n, t } from './lib/i18n/index.svelte'
  import { flushTaps } from './lib/taps'
  import { syncPush } from './lib/device'
  import Start from './ui/Start.svelte'
  import Pending from './ui/Pending.svelte'
  import ChildApp from './ui/child/ChildApp.svelte'
  import ParentApp from './ui/parent/ParentApp.svelte'

  onMount(() => {
    document.documentElement.lang = i18n.lang
    startTicking()
    void (async () => {
      await loadMe()
      if (app.me?.role) {
        await refresh()
        startSync()
        void flushTaps()
        void syncPush()
      }
      app.booted = true
    })()
    return stopSync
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

{#if !app.booted}
  <main class="page"><p class="muted">{t('Loading…')}</p></main>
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
    <p>{app.online ? t('Loading…') : t('No connection. Trying again…')}</p>
    <button onclick={() => refresh()}>{t('Try again')}</button>
  </main>
{/if}
