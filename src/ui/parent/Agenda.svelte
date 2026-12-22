<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { ApiError, command } from '../../lib/api'
  import { refresh } from '../../lib/store.svelte'
  import { dateTime, offsetLabel, timeOfDay } from '../../lib/format'
  import type { ParentState, ScheduleView } from '../../lib/protocol'
  import { act, errorText, feedback } from './act.svelte'
  import { selection } from './selection.svelte'
  import Feedback from './Feedback.svelte'
  import { localDate } from '../../domain/calendar'
  import { clock } from '../../lib/clock.svelte'

  const s = $derived(app.state as ParentState)
  const childName = (id: string) => s.children.find((c) => c.id === id)?.nickname ?? ''

  let editing = $state<string | null>(null)
  let date = $state('')
  let time = $state('')
  let ambiguous = $state<number[] | null>(null)
  let choice = $state<number | null>(null)

  // New routine schedule
  let routineId = $state('')
  let rDate = $state('')
  let rTime = $state('')
  let rAmbiguous = $state<number[] | null>(null)
  let rChoice = $state<number | null>(null)

  function edit(x: ScheduleView) {
    editing = x.id
    date = x.localDate
    time = x.localTime
    ambiguous = null
    choice = null
  }

  async function save(x: ScheduleView) {
    try {
      await command({ type: 'reschedule', scheduleId: x.id, date, time, choice: choice ?? undefined })
      editing = null
      feedback.message = t('Rescheduled.')
      feedback.kind = 'ok'
      await refresh()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'timeAmbiguous') {
        ambiguous = (e.params?.options as number[]) ?? null
        feedback.message = t('That time happens twice on that day (clock change). Choose which one.')
      } else feedback.message = errorText(e)
      feedback.kind = 'error'
    }
  }

  async function scheduleRoutine() {
    if (!selection.childId) return
    try {
      await command({ type: 'schedule', childId: selection.childId, kind: 'routine', routineId, date: rDate, time: rTime, choice: rChoice ?? undefined })
      feedback.message = t('Routine scheduled.')
      feedback.kind = 'ok'
      rAmbiguous = null
      rChoice = null
      await refresh()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'timeAmbiguous') {
        rAmbiguous = (e.params?.options as number[]) ?? null
        feedback.message = t('That time happens twice on that day (clock change). Choose which one.')
      } else feedback.message = errorText(e)
      feedback.kind = 'error'
    }
  }

  $effect(() => {
    if (!rDate) rDate = localDate(clock.now, s.settings.zone)
  })
</script>

<h1>{t('Schedule')}</h1>
<Feedback />
<section class="card">
  {#if s.schedules.length === 0}
    <p class="muted">{s.routines.length && selection.childId
        ? t('Nothing scheduled. Use “Start or schedule a task” on Today, or schedule a routine below.')
        : t('Nothing scheduled. Use “Start or schedule a task” on Today. To schedule a routine, create one in the Library first.')}</p>
  {:else}
    <table>
      <thead><tr><th>{t('When')}</th><th>{t('What')}</th><th>{t('Child')}</th><th>{t('State')}</th><th></th></tr></thead>
      <tbody>
        {#each s.schedules as x (x.id)}
          <tr>
            <td class="num">{dateTime(x.dueAt, s.settings.zone)}</td>
            <td>{x.name} {#if x.kind === 'routine'}<span class="muted small">({x.steps} {t('steps')})</span>{/if}</td>
            <td>{childName(x.childId)}</td>
            <td>{#if x.state === 'pending'}<span class="badge ok">{t('pending')}</span>{:else if x.state === 'conflict'}<span class="badge bad">{t('conflict')}</span>{:else}<span class="badge bad">{t('missed')}</span>{/if}</td>
            <td class="row">
              <button onclick={() => act({ type: 'startScheduleNow', scheduleId: x.id }, t('Task started.'))}>{t('Start now')}</button>
              <button onclick={() => edit(x)}>{t('Change')}</button>
              <button class="danger" onclick={() => act({ type: 'cancelSchedule', scheduleId: x.id })}>{t('Cancel')}</button>
            </td>
          </tr>
          {#if editing === x.id}
            <tr>
              <td colspan="5">
                <div class="field-row">
                  <div><label for="ed-date">{t('Date')}</label><input id="ed-date" type="date" bind:value={date} /></div>
                  <div><label for="ed-time">{t('Time')}</label><input id="ed-time" type="time" bind:value={time} /></div>
                </div>
                {#if ambiguous}
                  {#each ambiguous as opt (opt)}
                    <label><input type="radio" style="width:auto;min-height:auto" checked={choice === opt} onchange={() => (choice = opt)} /> {timeOfDay(opt, s.settings.zone)} ({offsetLabel(opt, s.settings.zone)})</label>
                  {/each}
                {/if}
                <div class="row"><button class="primary" onclick={() => save(x)}>{t('Save')}</button><button onclick={() => (editing = null)}>{t('Cancel')}</button></div>
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {/if}
</section>

{#if s.routines.length && selection.childId}
  <section class="card">
    <h2>{t('Schedule a routine for {name}', { name: childName(selection.childId) })}</h2>
    <p class="small muted">{t('Only the first step has a fixed time. The next steps start when you choose.')}</p>
    <label for="r-sel">{t('Routine')}</label>
    <select id="r-sel" bind:value={routineId}>
      <option value="" disabled>{t('Choose')}</option>
      {#each s.routines as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
    </select>
    <div class="field-row">
      <div><label for="r-date">{t('Date')}</label><input id="r-date" type="date" bind:value={rDate} /></div>
      <div><label for="r-time">{t('Time')}</label><input id="r-time" type="time" bind:value={rTime} /></div>
    </div>
    {#if rAmbiguous}
      {#each rAmbiguous as opt (opt)}
        <label><input type="radio" style="width:auto;min-height:auto" checked={rChoice === opt} onchange={() => (rChoice = opt)} /> {timeOfDay(opt, s.settings.zone)} ({offsetLabel(opt, s.settings.zone)})</label>
      {/each}
    {/if}
    <p><button class="primary" disabled={!routineId || !rDate || !rTime} onclick={scheduleRoutine}>{t('Schedule this')}</button></p>
  </section>
{/if}
