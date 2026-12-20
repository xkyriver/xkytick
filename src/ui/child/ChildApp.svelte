<script lang="ts">
  import { app, signOut, signOutProblem } from '../../lib/store.svelte'
  import { route, go } from '../../lib/router.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import type { ChildState } from '../../lib/protocol'
  import ChildHome from './ChildHome.svelte'
  import Ledger from '../shared/Ledger.svelte'
  import Progress from '../shared/Progress.svelte'
  import AlertsSetup from '../shared/AlertsSetup.svelte'

  const s = $derived(app.state as ChildState)
  let confirmLeave = $state(false)
  let leaveProblem = $state<string | null>(null)
  let leaving = $state(false)

  async function leave() {
    leaving = true
    leaveProblem = signOutProblem(await signOut())
    leaving = false
  }
</script>

<main class="page child" style="max-width: 640px">
  {#if !s.child}
    <p>{t('This device is no longer paired.')}</p>
  {:else if route.path === '/history'}
    <div class="spread"><h1>{t('History')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Ledger childId={s.child.id} zone={s.settings.zone} editable={false} />
  {:else if route.path === '/progress'}
    <div class="spread"><h1>{t('Progress')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Progress childId={s.child.id} forChild={true} />
  {:else if route.path === '/settings'}
    <div class="spread"><h1>{t('This device')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <AlertsSetup compact={true} />
    <div class="card">
      {#if confirmLeave}
        <p>{t('Unpair this device? The parent will need to pair it again.')}</p>
        {#if leaveProblem}<p class="banner small" role="alert">{leaveProblem}</p>{/if}
        <div class="row"><button class="danger" disabled={leaving} onclick={leave}>{t('Unpair')}</button><button onclick={() => ((confirmLeave = false), (leaveProblem = null))}>{t('Cancel')}</button></div>
      {:else}
        <button class="link" onclick={() => (confirmLeave = true)}>{t('Unpair this device')}</button>
      {/if}
    </div>
  {:else}
    <ChildHome />
    <p class="center"><button class="link" onclick={() => go('/settings')}>⚙ {t('Alerts, sound and language')}</button></p>
  {/if}
</main>

<style>
  .center {
    text-align: center;
  }
</style>
