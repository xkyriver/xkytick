<script lang="ts">
  import { ApiError, post } from '../lib/api'
  import { app } from '../lib/store.svelte'
  import { i18n, setLang, t } from '../lib/i18n/index.svelte'
  import { LANGS, type Lang } from '../lib/protocol'
  import { route } from '../lib/router.svelte'
  import { codeFrom, scan } from '../lib/qr'
  import { isIOS, isStandalone } from '../lib/device'
  import Welcome from './Welcome.svelte'

  let { onSignedIn }: { onSignedIn: () => Promise<void> } = $props()

  let mode = $state<'choose' | 'pair'>(route.params.get('code') ? 'pair' : 'choose')
  let code = $state(route.params.get('code') ?? '')
  let busy = $state(false)
  let error = $state<string | null>(route.params.get('error'))
  let scanning = $state(false)
  let video = $state<HTMLVideoElement>()
  let abort: AbortController | null = null

  const errorText = (c: string | null) =>
    c === 'codeInvalid'
      ? t('That code is wrong, expired or already used. Ask for a new one.')
      : c === 'tooManyAttempts'
        ? t('Too many wrong codes. Wait 15 minutes and ask for a new code.')
        : c === 'notAuthorized'
          ? t('This Google account is not allowed here.')
          : c === 'signupsClosed'
          ? t('This Google account has no family here, and new families cannot register right now.')
          : c === 'tooManyRequests'
          ? t('Too many attempts from this connection. Try again later.')
          : c === 'offline'
            ? t('No connection. Check the network and try again.')
            : c
              ? t('Something went wrong ({code}). Try again.', { code: c })
              : ''

  async function pair() {
    const c = codeFrom(code)
    if (!c) {
      error = 'codeInvalid'
      return
    }
    busy = true
    error = null
    try {
      await post('/api/pair', { code: c, lang: i18n.lang })
      await onSignedIn()
    } catch (e) {
      error = e instanceof ApiError ? e.code : 'unexpected'
    } finally {
      busy = false
    }
  }

  async function devSignIn() {
    busy = true
    try {
      await post('/auth/dev', { lang: i18n.lang })
      await onSignedIn()
    } catch (e) {
      error = e instanceof ApiError ? e.code : 'unexpected'
    } finally {
      busy = false
    }
  }

  async function startScan() {
    error = null
    scanning = true
    abort = new AbortController()
    try {
      await Promise.resolve()
      const found = await scan(video!, abort.signal)
      if (found) {
        code = found
        scanning = false
        await pair()
      }
    } catch {
      error = 'camera'
    } finally {
      scanning = false
    }
  }

  function stopScan() {
    abort?.abort()
    scanning = false
  }
</script>

<main class="page" style="max-width: 520px">
  <div class="spread" style="margin-bottom: 1rem">
    <h1>XkyTick</h1>
    <select aria-label={t('Language')} value={i18n.lang} onchange={(e) => setLang((e.currentTarget as HTMLSelectElement).value as Lang)} style="width: auto">
      {#each LANGS as l (l)}<option value={l}>{l === 'pt-PT' ? 'Português' : 'English'}</option>{/each}
    </select>
  </div>

  {#if error && error !== 'camera'}<p class="banner" role="alert">{errorText(error)}</p>{/if}

  {#if app.me?.signup && mode === 'choose'}
    <Welcome {onSignedIn} />
  {:else if mode === 'choose'}
    <div class="card stack">
      <h2>{t('Parent')}</h2>
      <p class="muted">{t('Start tasks, review them and manage points.')}</p>
      <a class="button primary" href="/auth/login">{t('Sign in with Google')}</a>
      {#if app.me?.open !== undefined}
        <p class="small muted">{app.me.open ? t('First time here? Sign in the same way and create your family. It is free.') : t('New families cannot register right now.')}</p>
      {/if}
      {#if app.me?.dev}
        <button onclick={devSignIn} disabled={busy}>{t('Local test: sign in as parent')}</button>
      {/if}
    </div>
    <div class="card stack">
      <h2>{t('Child')}</h2>
      <p class="muted">{t('Pair this device with the code shown on the parent’s screen.')}</p>
      {#if isIOS() && !isStandalone()}
        <p class="banner small">{t('On iPhone, first add XkyTick to the Home Screen (Share → Add to Home Screen) and open it from the icon. Then pair inside the app.')}</p>
      {/if}
      <button class="primary" onclick={() => (mode = 'pair')}>{t('Pair this device')}</button>
    </div>
  {:else}
    <div class="card stack">
      <h2>{t('Pair this device')}</h2>
      <p class="muted">{t('Scan the code on the parent’s screen, or type it.')}</p>
      {#if scanning}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video bind:this={video} style="width: 100%; border-radius: 12px; background: #000" muted></video>
        <button onclick={stopScan}>{t('Stop camera')}</button>
      {:else}
        <button onclick={startScan}>📷 {t('Scan code')}</button>
      {/if}
      {#if error === 'camera'}<p class="small muted">{t('The camera is not available here. Type the code instead.')}</p>{/if}
      <label for="code">{t('Code')}</label>
      <input id="code" bind:value={code} autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="12" inputmode="text" style="font-size: 1.6rem; letter-spacing: 0.2em; text-transform: uppercase" />
      <div class="row">
        <button class="primary" onclick={pair} disabled={busy || !code}>{t('Pair')}</button>
        <button onclick={() => { stopScan(); mode = 'choose' }}>{t('Back')}</button>
      </div>
    </div>
  {/if}
</main>
