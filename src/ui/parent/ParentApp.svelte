<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { route, go, replace } from '../../lib/router.svelte'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { command } from '../../lib/api'
  import { duration, fullDate, timeOfDay } from '../../lib/format'
  import type { NoticeView, ParentState } from '../../lib/protocol'
  import { act } from './act.svelte'
  import { selection } from './selection.svelte'
  import { appearance, showAppearance } from '../../lib/appearance.svelte'
  import { NEWS } from '../../lib/news'
  import { markSeen, toTell } from '../../lib/news-seen'
  import { update } from '../../lib/update.svelte'
  import Guardian from '../shared/Guardian.svelte'

  import Today from './Today.svelte'
  import Library from './Library.svelte'
  import Agenda from './Agenda.svelte'
  import LedgerPage from './LedgerPage.svelte'
  import Settings from './Settings.svelte'
  import Footer from './Footer.svelte'
  import Progress from '../shared/Progress.svelte'

  /**
   * A manual choice of child wins over a link to a task (Today's «Details»):
   * the task reference leaves the address first, so the screen restarted for
   * the new child does not reopen the previous child's task.
   */
  function chooseChild(id: string) {
    if (route.params.has('task')) replace(route.path)
    selection.childId = id
  }

  const s = $derived(app.state as ParentState)

  // Keep a valid selected child.
  $effect(() => {
    if (s.children.length && !s.children.some((c) => c.id === selection.childId)) selection.childId = s.children[0].id
  })

  $effect(() => showAppearance(appearance.choice))

  // After an update with something new, one notice, once on each device.
  let news = $state(toTell(NEWS, (app.state as ParentState).devices.find((d) => d.current)?.createdAt ?? Date.now()))
  function newsSeen() {
    markSeen(NEWS)
    news = []
  }
  $effect(() => {
    if (route.path === '/settings/news') newsSeen()
  })

  const inSettings = $derived(route.path === '/settings' || route.path.startsWith('/settings/'))
  const tabs = $derived([
    ['/', t('Today')],
    ['/library', t('Library')],
    ['/agenda', t('Schedule')],
    ['/ledger', t('Points')],
    ['/progress', t('Progress')],
    ['/settings', t('Settings')],
  ])

  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''

  function noticeText(n: NoticeView): string {
    switch (n.kind) {
      case 'devicePending':
        return t('A new device is waiting for confirmation ({label}).', { label: String(n.params.label ?? '') })
      case 'scheduleConflict':
        return t('Schedule conflict at {time} for {name}: the current task stayed. Start, reschedule or cancel the new one.', { time: String(n.params.time ?? ''), name: childName(n.childId) })
      case 'scheduleMissed':
        return t('The start at {time} for {name} did not happen (server unavailable). Start it again if you want.', { time: String(n.params.time ?? ''), name: childName(n.childId) })
      case 'exchanged':
        return t('{name} exchanged {n} points for {time}.', { name: childName(n.childId), n: Number(n.params.points), time: duration(Number(n.params.minutes)) })
      case 'staleDeclaration':
        if (n.params.reason === 'returned')
          return t('{name} tapped “I’m done!” before you said to keep going. That tap was not used.', { name: childName(n.childId) })
        return t('{name} tapped “I’m done!” for an attempt that had already changed. It was not used.', { name: childName(n.childId) })
      case 'noConfirm':
        return t('The device of {name} has not confirmed the start alert. It may not have received it.', { name: childName(n.childId) })
      case 'deliveryImpossible':
        return t('The device of {name} cannot get alerts (no alerts turned on and the app is closed).', { name: childName(n.childId) })
      default:
        return n.kind
    }
  }

  const legal = $derived(i18n.lang === 'pt-PT' ? '/pt' : '')

  async function dismiss(id: string) {
    await command({ type: 'dismissNotice', noticeId: id }).catch(() => undefined)
  }
</script>

<header class="bar">
  <div class="page spread" style="padding-top: 0.15rem; padding-bottom: 0.15rem">
    <a class="brand" href="#/"><img src="/favicon.svg" alt="" width="26" height="26" />XkyTick</a>
    <span class="row small">
      {#if !app.online}<span class="badge bad">{t('Offline')}</span>{:else if !app.live}<span class="badge warn">{t('Updating every 30 s')}</span>{:else}<span class="badge ok">{t('Connected')}</span>{/if}
    </span>
  </div>
  <nav class="page tabs" aria-label={t('Sections')}>
    {#each tabs as [path, label] (path)}
      <a href="#{path}" aria-current={route.path === path || (inSettings && path === '/settings') ? 'page' : undefined}>{label}</a>
    {/each}
  </nav>
</header>

<main class="page">
  {#if !app.online}<p class="banner small" role="status">{t('No connection. Changes are not possible until the connection returns; nothing is saved silently for later.')}</p>{/if}

  {#if s.terms}
    <div class="banner small" role="status">
      <strong>{t('The terms or the privacy policy change on {date}', { date: fullDate(s.terms.version) })}</strong>
      <p style="margin: 0.25rem 0">{s.terms.text}</p>
      <span class="row">
        <a href="{legal}/privacy/" target="_blank" rel="noreferrer">{t('Privacy policy')}</a>
        <a href="{legal}/terms/" target="_blank" rel="noreferrer">{t('Terms of use')}</a>
        <button onclick={() => s.terms && act({ type: 'seenTerms', version: s.terms.version })}>{t('I have read it')}</button>
      </span>
    </div>
  {/if}
  {#if news.length && !update.ready}
    <div class="banner spread small" role="status">
      <span>{t('XkyTick has something new.')}</span>
      <span class="row">
        <button onclick={() => go(`/settings/news?from=${news.at(-1)?.version}`)}>{t('See what’s new')}</button>
        <button class="link" onclick={newsSeen}>{t('Close')}</button>
      </span>
    </div>
  {/if}
  <!-- The settings already ask for the confirmation themselves. -->
  {#each s.notices.filter((n) => !(inSettings && n.kind === 'devicePending')) as n (n.id)}
    <div class="banner spread small" role="status">
      <span>{noticeText(n)} <span class="muted">{timeOfDay(n.at, s.settings.zone)}</span></span>
      <span class="row">
        {#if n.kind === 'devicePending'}<button onclick={() => go('/settings')}>{t('Open')}</button>{/if}
        {#if n.kind === 'scheduleConflict' || n.kind === 'scheduleMissed'}<button onclick={() => go('/agenda')}>{t('Open')}</button>{/if}
        {#if n.kind === 'exchanged'}<button onclick={() => { if (n.childId) chooseChild(n.childId); go('/ledger') }}>{t('Open')}</button>{/if}
        <button class="link" onclick={() => dismiss(n.id)}>{t('Dismiss')}</button>
      </span>
    </div>
  {/each}

  {#if s.children.length > 1 && !inSettings && route.path !== '/library'}
    <div class="row" role="radiogroup" aria-label={t('Child')} style="margin-bottom: 1rem">
      {#each s.children as c (c.id)}
        <button role="radio" aria-checked={selection.childId === c.id} class={{ primary: selection.childId === c.id }} onclick={() => chooseChild(c.id)}><Guardian id={c.guardian} size="1.9rem" round /> {c.nickname}</button>
      {/each}
    </div>
  {/if}

  <!-- Every child-dependent screen starts afresh for the selected child: no
       open editor, confirmation or draft carries over to another profile.
       Settings and Library belong to the family: they stay as they are, so creating
       the first profile (which selects it) does not wipe its own confirmation. -->
  {#key inSettings || route.path === '/library' ? null : selection.childId}
  {#if s.children.length === 0 && !inSettings}
    <div class="card stack">
      <h1>{t('Welcome')}</h1>
      <p>{t('Choose the child’s guardian and pair their device to begin.')}</p>
      <button class="primary" onclick={() => go('/settings/children')}>{t('Create profile')}</button>
    </div>
  {:else if route.path === '/library'}
    <Library />
  {:else if route.path === '/agenda'}
    <Agenda />
  {:else if route.path === '/ledger'}
    <LedgerPage />
  {:else if route.path === '/progress' && selection.childId}
    <h1>{t('Progress')}</h1>
    <Progress childId={selection.childId} forChild={false} />
  {:else if inSettings}
    <Settings />
  {:else}
    <Today />
  {/if}
  {/key}
</main>
<Footer />

<style>
  /* The logo's sky, up to the edge of the screen under a notch. */
  .bar {
    --focus: #ffd23f;
    background: var(--sky);
    position: sticky;
    top: 0;
    margin-top: calc(-1 * var(--safe-top));
    padding-top: var(--safe-top);
    z-index: 5;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
    font-weight: 700;
    color: #fff;
    text-decoration: none;
  }
  .badge {
    background: var(--card);
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    padding-top: 0;
    padding-bottom: 0.4rem;
  }
  .tabs a {
    padding: 0.55rem 0.8rem;
    border-radius: 10px;
    text-decoration: none;
    color: #fff;
    white-space: nowrap;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
  .tabs a[aria-current='page'] {
    background: #fff;
    color: #1b2a6b;
    font-weight: 600;
  }
</style>
