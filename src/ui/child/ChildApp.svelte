<script lang="ts">
  import { app, signOut, signOutProblem } from '../../lib/store.svelte'
  import { route, go } from '../../lib/router.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import type { ChildState } from '../../lib/protocol'
  import ChildHome from './ChildHome.svelte'
  import Ledger from '../shared/Ledger.svelte'
  import Progress from '../shared/Progress.svelte'
  import AlertsSetup from '../shared/AlertsSetup.svelte'
  import Scene from './theme/Scene.svelte'
  import Exchange from './Exchange.svelte'
  import Themes from './Themes.svelte'
  import { look } from '../../lib/theme.svelte'
  import { applyUpdate, update } from '../../lib/update.svelte'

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

<div class="world" data-theme={look.theme}>
<div class="behind"><Scene theme={look.theme} /></div>
<main class="page child" style="max-width: 640px">
  {#if !s.child}
    <p class="card">{t('This device is no longer paired.')}</p>
  {:else if route.path === '/history'}
    <div class="card spread head"><h1>{t('History')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Ledger childId={s.child.id} zone={s.settings.zone} editable={false} />
  {:else if route.path === '/progress'}
    <div class="card spread head"><h1>{t('Progress')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Progress childId={s.child.id} forChild={true} />
  {:else if route.path === '/exchange'}
    <div class="card spread head"><h1>{t('Exchange points')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Exchange />
  {:else if route.path === '/theme'}
    <div class="card spread head"><h1>{t('Themes')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <Themes />
  {:else if route.path === '/settings'}
    <div class="card spread head"><h1>{t('This device')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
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
    <div class="card spread">
      <span class="small muted">XkyTick {__APP_VERSION__} ({__APP_BUILD__})</span>
      {#if update.ready}<button onclick={applyUpdate}>{t('Update')}</button>{/if}
    </div>
  {:else}
    <ChildHome />
  {/if}
</main>
</div>

<style>
  .behind {
    position: fixed;
    inset: 0;
    z-index: -1;
  }
  .head {
    padding: 0.6rem 1rem;
  }
  .head h1 {
    margin: 0;
  }
  /* Room at the end, so the characters on the ground are not always covered. */
  .child {
    padding-bottom: 8rem;
  }
  .world[data-theme='space'] {
    --brand: #4a3db8;
  }
  .world[data-theme='sea'] {
    --brand: #0b5a86;
  }
  .world[data-theme='dinos'] {
    --brand: #8f3f00;
  }
  @media (prefers-color-scheme: dark) {
    .world[data-theme='space'] {
      --brand: #b3a8ff;
      --brand-ink: #150f3d;
    }
    .world[data-theme='sea'] {
      --brand: #74c8f2;
      --brand-ink: #04202f;
    }
    .world[data-theme='dinos'] {
      --brand: #ffb680;
      --brand-ink: #2c1300;
    }
  }
</style>
