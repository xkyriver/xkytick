<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { dateTime } from '../../lib/format'
  import type { ParentState } from '../../lib/protocol'
  import { selection } from './selection.svelte'
  import { act } from './act.svelte'
  import TaskCard from './TaskCard.svelte'
  import StartTask from './StartTask.svelte'
  import Feedback from './Feedback.svelte'
  import { go } from '../../lib/router.svelte'

  const s = $derived(app.state as ParentState)
  const child = $derived(s.children.find((c) => c.id === selection.childId) ?? s.children[0])
  const schedules = $derived(s.schedules.filter((x) => x.childId === child?.id))
</script>

{#if child}
  <div class="spread">
    <h1>{child.avatar} {child.nickname}</h1>
    <span class="balance">★ <strong class="num">{child.balance}</strong> {t('points')}</span>
  </div>
  <Feedback />

  <div class="layout">
    <div>
      {#if child.active}
        <!-- A new card (and no open dialog) for another child, task or attempt. -->
        {#key `${child.id}:${child.active.id}:${child.active.attempt}`}
          <TaskCard task={child.active} {child} zone={s.settings.zone} />
        {/key}
      {:else}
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

      {#if child.lastResult && child.lastResult.revision > 0}
        <div class="card small">
          {t('Last review: {name}, {p} points', { name: child.lastResult.name, p: child.lastResult.points })}
          {#if child.lastResult.note}· “{child.lastResult.note}”{/if}
          <button class="link" onclick={() => go(`/ledger?task=${child.lastResult!.taskId}`)}>{t('Details')}</button>
        </div>
      {/if}
    </div>
    <div>
      <StartTask childId={child.id} busyChild={!!child.active} />
      {#if s.routines.length}
        <section class="card">
          <h2>{t('Routines')}</h2>
          <div class="row">
            {#each s.routines as r (r.id)}
              <button disabled={!!child.active} onclick={() => act({ type: 'startRoutine', childId: child.id, routineId: r.id }, t('Routine started.'))}>▶ {r.name} <span class="muted small">({r.steps.length})</span></button>
            {/each}
          </div>
        </section>
      {/if}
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
  @media (min-width: 900px) {
    .layout {
      grid-template-columns: 1.2fr 1fr;
    }
  }
</style>
