<script lang="ts">
  // After Google identified someone who has no family yet: what is kept, who may
  // register, and the terms. The family is created only when this is accepted.
  import { ApiError, post } from '../lib/api'
  import { app } from '../lib/store.svelte'
  import { i18n, t } from '../lib/i18n/index.svelte'
  import { replace } from '../lib/router.svelte'
  import { TERMS_VERSION } from '../lib/terms'

  let { onSignedIn }: { onSignedIn: () => Promise<void> } = $props()

  let adult = $state(false)
  let terms = $state(false)
  let busy = $state(false)
  let error = $state<string | null>(null)
  const base = $derived(i18n.lang === 'pt-PT' ? '/pt' : '')

  const errorText = (c: string) =>
    c === 'signupsClosed'
      ? t('New families cannot register right now.')
      : c === 'signupsFull'
        ? t('There is no room for more families right now.')
        : c === 'signupExpired'
          ? t('Too much time went by. Sign in with Google again.')
          : c === 'tooManyAttempts' || c === 'tooManyRequests'
            ? t('Too many attempts from this connection. Try again later.')
            : c === 'offline'
              ? t('No connection. Check the network and try again.')
              : t('Something went wrong ({code}). Try again.', { code: c })

  async function create(e: Event) {
    e.preventDefault()
    busy = true
    error = null
    try {
      await post('/auth/signup', { adult, terms: terms ? TERMS_VERSION : '', lang: i18n.lang })
      replace('/')
      await onSignedIn()
    } catch (err) {
      error = err instanceof ApiError ? err.code : 'unexpected'
    } finally {
      busy = false
    }
  }

  function leave() {
    if (app.me) app.me.signup = undefined
    replace('/')
  }
</script>

<form class="card stack" onsubmit={create}>
  <h2>{t('Create your family')}</h2>
  <p>{t('You get a space of your own, with sample tasks to start from. Then you add each child and pair their device with a code.')}</p>
  <p class="small muted">{t('XkyTick keeps the tasks, times and points of your family. Nothing is typed: each child goes by one of our guardians, and tasks and notes come from a list.')}</p>
  {#if error}<p class="banner" role="alert">{errorText(error)}</p>{/if}
  <label class="check"><input type="checkbox" bind:checked={adult} required /> <span>{t('I am an adult and I am responsible for the children I will add.')}</span></label>
  <label class="check"><input type="checkbox" bind:checked={terms} required /> <span>{t('I accept the terms and I have read the privacy policy.')}</span></label>
  <p class="small"><a href="{base}/terms/" target="_blank" rel="noreferrer">{t('Terms of use')}</a> · <a href="{base}/privacy/" target="_blank" rel="noreferrer">{t('Privacy policy')}</a></p>
  <div class="row">
    <button class="primary" type="submit" disabled={busy || !adult || !terms}>{t('Create my family')}</button>
    <button type="button" onclick={leave}>{t('Not now')}</button>
  </div>
</form>

<style>
  .check {
    display: flex;
    gap: 0.7rem;
    align-items: flex-start;
    min-height: 44px;
    margin: 0;
    font-weight: 500;
    cursor: pointer;
  }
  .check input {
    flex: none;
    width: 1.4rem;
    height: 1.4rem;
    margin: 0.1rem 0 0;
  }
</style>
