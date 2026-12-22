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
  import { isHunter, look } from '../../lib/theme.svelte'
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

<div class={{ world: true, night: isHunter(look.theme) }} data-theme={look.theme}>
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
  .world[data-theme='ninja'] {
    --brand: #a81f3a;
  }
  .world[data-theme='sakura'] {
    --brand: #a82457;
  }
  .world[data-theme='mecha'] {
    --brand: #1d4fa8;
  }
  .world[data-theme='magic'] {
    --brand: #5b35b8;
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
    .world[data-theme='ninja'] {
      --brand: #ff9aa8;
      --brand-ink: #33060f;
    }
    .world[data-theme='sakura'] {
      --brand: #ffa8c5;
      --brand-ink: #380a1c;
    }
    .world[data-theme='mecha'] {
      --brand: #8cc4ff;
      --brand-ink: #06203f;
    }
    .world[data-theme='magic'] {
      --brand: #c7b0ff;
      --brand-ink: #1c0d42;
    }
  }

  /* Themes for teenagers: the dark palette of app.css, tinted, in light mode too. */
  .night {
    --card: #111827;
    --ink: #eef2f7;
    --muted: #a9b4c4;
    --line: #2f3b50;
    --green: #6fd38e;
    --green-bg: #10301f;
    --yellow: #f2c14e;
    --yellow-bg: #3a2d08;
    --red: #ff8a80;
    --red-bg: #3d1512;
    --late: #f29ad6;
    --late-bg: #3a1530;
    --focus: #8ab4ff;
    color: var(--ink);
    color-scheme: dark;
  }
  .night[data-theme='portal'] {
    --bg: #081226;
    --line: #1f5876;
    --brand: #37d5ff;
    --brand-ink: #04202b;
  }
  .night[data-theme='eclipse'] {
    --bg: #1a080e;
    --card: #1f1119;
    --line: #6b2a26;
    --brand: #ff9a63;
    --brand-ink: #2e0f02;
  }
  .night[data-theme='storm'] {
    --bg: #0a1416;
    --card: #121d20;
    --line: #5a5430;
    --brand: #ffd24d;
    --brand-ink: #2a2000;
  }
</style>
