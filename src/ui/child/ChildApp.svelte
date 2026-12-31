<script lang="ts">
  import { untrack } from 'svelte'
  import { app, signOut, signOutProblem } from '../../lib/store.svelte'
  import { route, go } from '../../lib/router.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import type { ChildState } from '../../lib/protocol'
  import ChildHome from './ChildHome.svelte'
  import Ledger from '../shared/Ledger.svelte'
  import Progress from '../shared/Progress.svelte'
  import AlertsSetup from '../shared/AlertsSetup.svelte'
  import Stage from './theme/Stage.svelte'
  import Exchange from './Exchange.svelte'
  import Themes from './Themes.svelte'
  import GuardianPage from './GuardianPage.svelte'
  import { showAppearance } from '../../lib/appearance.svelte'
  import { isHunter, look } from '../../lib/theme.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { moodAfter } from '../../lib/mood'
  import { applyUpdate, update } from '../../lib/update.svelte'

  const PAGES = ['/history', '/progress', '/exchange', '/settings', '/guardian']
  const s = $derived(app.state as ChildState)
  const active = $derived(s.child?.active ?? null)
  const turn = $derived(active ? `${active.id}:${active.attempt}:${active.round}` : '')
  // Once the child has told the parent there is nothing left to do on the task
  // card, so they may leave it. A task given back or a new one takes the screen.
  let left = $state('')
  const waiting = $derived(active?.state === 'awaiting' && left === turn)
  let shown = ''
  $effect(() => {
    if (active?.state !== 'running' || shown === turn) return
    shown = turn
    if (untrack(() => route.path) !== '/') go('/')
  })
  // The characters show on the overview and while choosing a theme. During a task
  // there is no room for them: one of them sits on the task card (ChildHome).
  const onStage = $derived(look.theme !== 'plain' && !!s.child && (route.path === '/theme' || ((!active || waiting) && !PAGES.includes(route.path))))
  // The parent's light or dark choice is not for the child's themes.
  $effect(() => showAppearance('auto'))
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
<div class="behind"></div>
{#if onStage}<Stage theme={look.theme} mood={moodAfter(s.child?.lastResult, clock.now)} />{/if}
<main class={{ page: true, child: true, below: onStage }} style="max-width: 640px">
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
  {:else if route.path === '/guardian'}
    <div class="card spread head"><h1>{t('My guardian')}</h1><button onclick={() => go('/')}>{t('Back')}</button></div>
    <GuardianPage id={s.child.guardian} />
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
    <ChildHome {waiting} onLeave={() => (left = turn)} onReturn={() => (left = '')} />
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
  .below {
    padding-top: 0;
  }
  /* The ground of each scene, going on below the stage. */
  .world[data-theme='space'] .behind {
    background: #d9cff2;
  }
  .world[data-theme='sea'] .behind {
    background: #f6dc9c;
  }
  .world[data-theme='forest'] .behind {
    background: #5aa84d;
  }
  .world[data-theme='dinos'] .behind {
    background: #7fb04c;
  }
  .world[data-theme='ninja'] .behind {
    background: #110d2b;
  }
  .world[data-theme='sakura'] .behind {
    background: #76b06b;
  }
  .world[data-theme='mecha'] .behind {
    background: #0a1833;
  }
  .world[data-theme='portal'] .behind {
    background: #081022;
  }
  .world[data-theme='eclipse'] .behind {
    background: #10050a;
  }
  .world[data-theme='storm'] .behind {
    background: #0c1518;
  }
  @media (prefers-color-scheme: dark) {
    .world:not(.night) .behind {
      filter: brightness(0.5);
    }
  }
  /* Space and Plain wear the app's own colours. */
  .world[data-theme='forest'] {
    --brand: #0f5c4c;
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
  @media (prefers-color-scheme: dark) {
    .world[data-theme='forest'] {
      --brand: #4fc3a1;
      --brand-ink: #062019;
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
    --star: #ffd23f;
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
