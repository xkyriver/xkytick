<script lang="ts">
  import { ApiError, post } from '../../../lib/api'
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { stopSync } from '../../../lib/store.svelte'

  const base = $derived(i18n.lang === 'pt-PT' ? '/pt' : '')
  const word = $derived(t('ERASE'))
  let typed = $state('')
  let busy = $state(false)
  let error = $state<string | null>(null)

  async function erase(e: Event) {
    e.preventDefault()
    busy = true
    error = null
    try {
      await post('/api/account/erase', { confirm: true })
      stopSync()
      location.replace('/app/')
    } catch (err) {
      busy = false
      error = err instanceof ApiError && err.code === 'offline' ? t('No connection. Check the network and try again.') : t('It was not possible to erase everything. Try again.')
    }
  }
</script>

<section class="card stack" aria-labelledby="account-h">
  <h2 id="account-h">{t('Account')}</h2>
  <p>{t('You sign in with Google. XkyTick keeps no password and no email address.')}</p>
  <p class="small"><a href="{base}/privacy/" target="_blank" rel="noreferrer">{t('Privacy policy')}</a> · <a href="{base}/terms/" target="_blank" rel="noreferrer">{t('Terms of use')}</a></p>
</section>

<form class="card stack" aria-labelledby="erase-h" onsubmit={erase}>
  <h2 id="erase-h">{t('Erase the account')}</h2>
  <p>{t('This erases the family for everyone: children, tasks, points and history. The children’s devices stop working with it. It cannot be undone.')}</p>
  <p class="small"><a href="#/settings/data">{t('Export the family data first')}</a></p>
  <label for="erase-word">{t('To confirm, write {word}', { word })}</label>
  <input id="erase-word" bind:value={typed} autocomplete="off" autocapitalize="characters" spellcheck="false" />
  {#if error}<p class="banner" role="alert">{error}</p>{/if}
  <button class="danger" type="submit" disabled={busy || typed.trim().toUpperCase() !== word}>{t('Erase everything')}</button>
</form>
