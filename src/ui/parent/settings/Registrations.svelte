<script lang="ts">
  // Only for the parent of the installation's own family: whether other
  // families may register. The families already in are never affected.
  import { get, post } from '../../../lib/api'
  import { t } from '../../../lib/i18n/index.svelte'
  import { errorText } from '../act.svelte'

  let now = $state<{ open: boolean; families: number; max: number } | null>(null)
  let busy = $state(false)
  let error = $state<string | null>(null)

  async function run(work: Promise<{ open: boolean; families: number; max: number }>) {
    busy = true
    error = null
    try {
      now = await work
    } catch (e) {
      error = errorText(e)
    } finally {
      busy = false
    }
  }
  void run(get('/api/registrations/settings'))
</script>

<section class="card stack" aria-labelledby="reg-h">
  <h2 id="reg-h">{t('New families')}</h2>
  {#if error}<p class="banner" role="alert">{error}</p>{/if}
  {#if now}
    <p role="status"><strong>{now.open ? t('Open: anyone with a Google account can create a family.') : t('Closed: nobody new can register.')}</strong></p>
    <p class="muted">{t('{n} of {max} families registered, besides yours.', { n: now.families, max: now.max })}</p>
    <button class={now.open ? 'danger' : 'primary'} disabled={busy} onclick={() => run(post('/api/registrations/settings', { open: !now!.open }))}>{now.open ? t('Close registrations') : t('Open registrations')}</button>
    <p class="small muted">{t('Closing does not affect the families already registered. A change takes up to a minute to reach everyone.')}</p>
  {/if}
</section>
