<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { dateTime, duration } from '../../lib/format'
  import type { ParentState } from '../../lib/protocol'
  import { selection } from './selection.svelte'
  import { act } from './act.svelte'
  import TaskCard from './TaskCard.svelte'
  import StartTask from './StartTask.svelte'
  import Feedback from './Feedback.svelte'
  import { clock } from '../../lib/clock.svelte'
  import { exchangeToday } from '../../lib/exchange'
  import { go } from '../../lib/router.svelte'
  import Guardian from '../shared/Guardian.svelte'

  const s = $derived(app.state as ParentState)
  const child = $derived(s.children.find((c) => c.id === selection.childId) ?? s.children[0])
  const exchanged = $derived(child ? exchangeToday({ settings: s.settings, child }, clock.now).minutes : 0)
  const schedules = $derived(s.schedules.filter((x) => x.childId === child?.id))
</script>

{#if child}
  <div class="spread">
    <h1><Guardian id={child.guardian} size="2.6rem" round /> {child.nickname}</h1>
    <span class="balance"><span class="star">★</span> <strong class="num">{child.balance}</strong> {child.balance === 1 ? t('point') : t('points')}</span>
  </div>
  <Feedback />

  <!-- With nothing to follow, starting something comes first. -->
  <div class={{ layout: true, idle: !child.active && !child.ready.length }}>
    <div>
      {#if child.active}
        <!-- A new card (and no open dialog) for another child, task or attempt. -->
        {#key `${child.id}:${child.active.id}:${child.active.attempt}`}
          <TaskCard task={child.active} {child} zone={s.settings.zone} />
        {/key}
      {:else if child.ready.length}
        <div class="card"><p class="muted">{t('No task running.')}</p></div>
      {/if}

      {#each child.ready as r (r.id)}
        <div class="card spread">
          <span>{r.icon} <strong>{r.name}</strong> {#if r.run}<span class="muted small">{t('Routine “{name}”, step {a} of {b}', { name: r.run.name, a: r.run.step, b: r.run.steps })}</span>{/if}</span>
          <span class="row">
            <button class="primary" disabled={!!child.active} onclick={() => act({ type: 'startReady', taskId: r.id })}>{t('Start next step')}</button>
            {#if r.run}<button class="link" onclick={() => act({ type: 'endRoutine', runId: r.run!.id })}>{t('End routine')}</button>{/if}
          </span>
        </div>
      {/each}

      {#if exchanged > 0}<div class="card small">🎁 {t('Exchanged today: {time}', { time: duration(exchanged) })}</div>{/if}
      {#if child.lastResult && child.lastResult.revision > 0}
        <div class="card small">
          {Math.abs(child.lastResult.points) === 1
            ? t('Last review: {name}, {p} point', { name: child.lastResult.name, p: child.lastResult.points })
            : t('Last review: {name}, {p} points', { name: child.lastResult.name, p: child.lastResult.points })}
          {#if child.lastResult.note}· “{child.lastResult.note}”{/if}
          <button class="link" onclick={() => go(`/ledger?task=${child.lastResult!.taskId}`)}>{t('Details')}</button>
        </div>
      {/if}
    </div>
    <div>
      <StartTask childId={child.id} busyChild={!!child.active} />
      {#if schedules.length}
        <section class="card">
          <h2>{t('Scheduled')}</h2>
          <ul>
            {#each schedules as x (x.id)}
              <li>{dateTime(x.dueAt, s.settings.zone)} · {x.name} {#if x.state !== 'pending'}<span class="badge bad">{x.state === 'conflict' ? t('conflict') : t('missed')}</span>{/if}</li>
            {/each}
          </ul>
          <button class="link" onclick={() => go('/agenda')}>{t('Open schedule')}</button>
        </section>
      {/if}
    </div>
  </div>
{/if}

<style>
  .balance {
    font-size: 1.2rem;
  }
  .layout {
    display: grid;
    gap: 1rem;
  }
  .idle > :last-child {
    order: -1;
  }
  @media (min-width: 900px) {
    .layout {
      grid-template-columns: 1.2fr 1fr;
    }
  }
</style>
