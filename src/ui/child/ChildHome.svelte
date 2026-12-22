<script lang="ts">
  import { onMount } from 'svelte'
  import { app, ackOpened, refresh } from '../../lib/store.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { clock as fmt, clockUp, signed, timeOfDay } from '../../lib/format'
  import { view } from '../../lib/task'
  import { acceptedFor, flushTaps, forgetAccepted, onTapOutcome, onTapsChange, pendingFor, tap, type PendingTap } from '../../lib/taps'
  import { keepAwake, onSoundChange, playTune, soundReady, stopTune, unlockSound } from '../../lib/device'
  import type { ChildState } from '../../lib/protocol'
  import { go } from '../../lib/router.svelte'

  const s = $derived(app.state as ChildState)
  const c = $derived(s.child!)
  const task = $derived(c.active)
  const zone = $derived(s.settings.zone)

  let localTap = $state<PendingTap | null>(null)
  let staleTap = $state(false)
  let playing = $state(false)
  let soundOn = $state(soundReady())
  let announce = $state('')

  function readTap() {
    if (!task) {
      localTap = null
      return
    }
    // Once the state shows the request, the server's frozen time takes over.
    if (task.state === 'awaiting') forgetAccepted(task.id, task.attempt)
    localTap = pendingFor(task.id, task.attempt, task.round) ?? (task.state === 'awaiting' ? null : acceptedFor(task.id, task.attempt, task.round))
  }
  $effect(() => {
    void task?.id
    void task?.attempt
    void task?.round
    void task?.state
    readTap()
  })
  onMount(() => {
    const offChange = onTapsChange(readTap)
    const offOutcome = onTapOutcome((_, o) => {
      if (o === 'stale' || o === 'refused') staleTap = true
      // Accepted: read the state now, so the screen catches up with the server.
      if (o === 'applied' || o === 'duplicate') void refresh()
      readTap()
    })
    const offSound = onSoundChange(() => (soundOn = soundReady()))
    return () => {
      offSound()
      offChange()
      offOutcome()
    }
  })

  const v = $derived(task ? view(task, clock.now, task.state === 'awaiting' ? null : localTap?.tapAt) : null)
  const showing = $derived(task ? (localTap && task.state !== 'awaiting' ? 'tapped' : task.state === 'running' && v && v.late > 0 ? 'late' : task.state) : 'free')

  // Technical confirmation that this screen shows the task.
  $effect(() => {
    if (task && (task.state === 'running' || task.state === 'paused')) ackOpened(task.id, task.attempt, task.openedAt)
  })

  // Keep the screen on only while a task runs here, in the foreground.
  const awake = $derived(!!task && task.state === 'running' && !localTap)
  $effect(() => {
    keepAwake(awake)
    return () => keepAwake(false)
  })

  // Tune at the start and at the end, only while visible and after a tap enabled sound.
  let lastStart = ''
  let lastEnd = ''
  $effect(() => {
    if (!task || task.state !== 'running') return
    const key = `${task.id}:${task.attempt}`
    if (key !== lastStart) {
      lastStart = key
      if (v && v.T < 5000 && document.visibilityState === 'visible') playing = playTune()
      announce = t('New task: {name}', { name: task.name })
    }
    if (v && v.late > 0 && lastEnd !== key && v.late < 5000) {
      lastEnd = key
      if (document.visibilityState === 'visible') playing = playTune()
      announce = t('Time is up')
    }
  })
  $effect(() => {
    if (!task || task.state !== 'running') {
      stopTune()
      playing = false
    }
  })

  async function done() {
    if (!task) return
    stopTune()
    playing = false
    staleTap = false
    const p = tap(task.id, task.attempt, task.round)
    localTap = p
    announce = t('Saved. Telling the parent.')
    await flushTaps()
    readTap()
  }

  async function enableSound() {
    soundOn = await unlockSound()
  }

  function silence() {
    stopTune()
    playing = false
  }

  const recent = $derived(c.lastResult && clock.now - c.lastResult.evaluatedAt < 3 * 3600_000 ? c.lastResult : null)
</script>

<div class="sr-only" aria-live="polite">{announce}</div>

<div class="spread top">
  <span class="balance" aria-label={t('Balance: {n} points', { n: c.balance })}>★ <strong class="num">{c.balance}</strong> {t('points')}</span>
  <span class="row">
    <button onclick={() => go('/history')}>{t('History')}</button>
    <button onclick={() => go('/progress')}>{t('Progress')}</button>
  </span>
</div>

{#if !soundOn}
  <button class="sound-cta" onclick={enableSound}>🔔 {t('Tap to turn on sound')}</button>
{/if}
{#if playing}
  <div class="row" style="justify-content: center; margin-bottom: 0.5rem">
    <button class="primary" onclick={silence}>🔕 {t('I heard it')}</button>
  </div>
{/if}
{#if !app.online}<p class="banner small" role="status">{t('No connection. The time keeps counting on the server.')}</p>{/if}
{#if staleTap}<p class="banner small" role="status">{t('The task changed in the meantime, so your tap was not used. Ask the parent.')}</p>{/if}

{#if task && v}
  <section class="task card band-{showing === 'late' ? 'late' : showing === 'running' ? v.band : 'none'}" aria-labelledby="task-name">
    <div class="icon" aria-hidden="true">{task.icon}</div>
    <h1 id="task-name" class="name">{task.name}</h1>
    {#if task.run}<p class="muted small">{t('Step {a} of {b}', { a: task.run.step, b: task.run.steps })}</p>{/if}

    {#if showing === 'running'}
      <p class="big num">{clockUp(v.left)}</p>
      <p class="label">{t('left to finish')}</p>
      <div class="bar" role="img" aria-label={t('{p}% of the time left', { p: Math.round(v.fraction * 100) })}>
        <span style="width: {v.fraction * 100}%"></span>
      </div>
      <p class="num">{t('{a} of {b} gone', { a: fmt(v.T), b: fmt(v.D) })}</p>
      <p class="num"><span class="points-pos">{t('On time {p}', { p: signed(task.value) })}</span> · <span class="points-neg">{t('If late {p}', { p: signed(-task.value) })}</span></p>
      <p class="shape" aria-hidden="true">{v.band === 'green' ? '●●●' : v.band === 'yellow' ? '●●○' : '●○○'}</p>
    {:else if showing === 'late'}
      <p class="big num">+{fmt(v.late)}</p>
      <p class="label">{t('Time is up. {a} more have passed.', { a: fmt(v.late) })}</p>
      <p class="num">{t('Total {a} of {b}', { a: fmt(v.T), b: fmt(v.D) })}</p>
      <p class="num">{t('Expected result {p}', { p: signed(v.proposal) })} · <span class="muted">{t('your points are still {n}', { n: c.balance })}</span></p>
    {:else if showing === 'paused'}
      <p class="big num">{clockUp(v.left)}</p>
      <p class="label">⏸ {t('Paused')}</p>
      <p class="muted">{t('Only the parent can continue the task.')}</p>
    {:else if showing === 'tapped'}
      <p class="big num">{fmt(v.T)}</p>
      <p class="label">{t('Saved the time. Still trying to tell the parent.')}</p>
    {:else if showing === 'awaiting'}
      <p class="big num">{fmt(v.T)}</p>
      <p class="label">✓ {t('You told the parent')}</p>
      {#if task.frozenAt}<p class="muted">{t('At {time}, after {a} of {b}', { time: timeOfDay(task.frozenAt, zone), a: fmt(v.T), b: fmt(v.D) })}</p>{/if}
      <p class="muted small">{t('No need to tap again. The parent will check.')}</p>
    {/if}

    {#if (showing === 'running' || showing === 'late') && !localTap}
      <button class="done" onclick={done}>{t('I’m done!')}</button>
    {/if}
  </section>
{:else}
  <section class="card free" aria-labelledby="free-h">
    <h1 id="free-h">{t('No task right now')}</h1>
    {#if c.ready.length}
      <p>{t('Next: {name}. The parent will start it.', { name: c.ready[0].name })}</p>
    {:else if c.nextSchedule}
      <p>{t('Next task at {time}: {name}', { time: c.nextSchedule.localTime, name: c.nextSchedule.name })}</p>
    {/if}
    {#if recent}
      <div class="result card">
        <p class="icon" aria-hidden="true">{recent.icon}</p>
        <h2>{recent.name}</h2>
        {#if recent.decision === 'void'}
          <p>{t('The task was cancelled. Your points stayed the same.')}</p>
        {:else if recent.decision === 'neutral'}
          <p>{t('No points this time. Your points stayed the same.')}</p>
        {:else}
          <p class="result-points {recent.points > 0 ? 'points-pos' : 'points-neg'}">{signed(recent.points)}</p>
          {#if recent.decision === 'approve'}<p aria-hidden="true">🎉</p>{/if}
        {/if}
        {#if recent.note}<p class="note">“{recent.note}”</p>{/if}
        <p class="muted small">{t('Points now: {n}', { n: c.balance })}</p>
      </div>
    {/if}
  </section>
{/if}

<style>
  .top {
    margin-bottom: 0.75rem;
  }
  .balance {
    font-size: 1.25rem;
  }
  .sound-cta {
    width: 100%;
    margin-bottom: 0.75rem;
  }
  .task {
    text-align: center;
    padding: 1.25rem 1rem 1.5rem;
  }
  .band-none {
    background: var(--card);
  }
  .icon {
    font-size: 3.2rem;
    margin: 0;
  }
  .name {
    font-size: 1.6rem;
    color: var(--ink);
  }
  .big {
    font-size: clamp(3.5rem, 22vw, 6rem);
    font-weight: 700;
    margin: 0.25rem 0 0;
    line-height: 1;
    color: var(--ink);
  }
  .label {
    font-size: 1.2rem;
    font-weight: 600;
  }
  .bar {
    height: 18px;
    border-radius: 999px;
    background: var(--line);
    overflow: hidden;
    margin: 0.75rem auto;
    max-width: 420px;
    border: 2px solid currentColor;
  }
  .bar span {
    display: block;
    height: 100%;
    background: currentColor;
  }
  .shape {
    letter-spacing: 0.3em;
    font-size: 1.1rem;
  }
  .done {
    margin-top: 1rem;
    font-size: 1.5rem;
    font-weight: 700;
    min-height: 72px;
    width: 100%;
    max-width: 420px;
    background: var(--brand);
    color: var(--brand-ink);
    border: none;
  }
  .free {
    text-align: center;
  }
  .result .icon {
    font-size: 2.4rem;
  }
  .result-points {
    font-size: 2.6rem;
    margin: 0;
  }
  .note {
    font-style: italic;
  }
</style>
