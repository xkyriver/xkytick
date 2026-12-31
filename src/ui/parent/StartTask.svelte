<script lang="ts">
  import { tick } from 'svelte'
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { ApiError, command } from '../../lib/api'
  import { refresh } from '../../lib/store.svelte'
  import { offsetLabel, signed, timeOfDay } from '../../lib/format'
  import { localDate } from '../../domain/calendar'
  import { clock } from '../../lib/clock.svelte'
  import type { ParentState, RoutineView, StepParams, TemplateView } from '../../lib/protocol'
  import { arrange, type Entry } from '../../lib/shelf'
  import { TASKS, taskDefaults } from '../../lib/catalogue'
  import TaskPicker from './TaskPicker.svelte'
  import Organise from './Organise.svelte'
  import { act, errorText, feedback } from './act.svelte'

  // Groups left open stay so on this device.
  const KEY = 'xkytick.groups'
  function stored(): string[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
    } catch {
      return []
    }
  }
  let unfolded = $state<string[]>(stored())
  function fold(id: string) {
    unfolded = unfolded.includes(id) ? unfolded.filter((x) => x !== id) : [...unfolded, id]
    try {
      localStorage.setItem(KEY, JSON.stringify(unfolded))
    } catch {
      // Storage not available: it lasts until the app closes.
    }
  }

  let organising = $state(false)
  function organise() {
    open = false
    shown = null
    feedback.message = null
    show(true)
  }
  let card: HTMLElement
  /** Both screens are long: start each from its title. */
  async function show(on: boolean) {
    organising = on
    await tick()
    if (card.getBoundingClientRect().top < 0) card.scrollIntoView()
  }

  let { childId, busyChild }: { childId: string; busyChild: boolean } = $props()

  const s = $derived(app.state as ParentState)
  const shelf = $derived(arrange(s.settings.shelf, s))

  let picked = $state<TemplateView | null>(null)
  /** The catalogue's id. */
  let name = $state('')
  let mins = $state(10)
  let value = $state(1)
  let saveTemplate = $state(false)
  let updateTemplate = $state(false)
  let when = $state<'now' | 'later'>('now')
  let date = $state('')
  let time = $state('')
  let ambiguous = $state<number[] | null>(null)
  let choice = $state<number | null>(null)
  let busy = $state(false)
  let open = $state(false)

  function pick(tpl: TemplateView | null) {
    picked = tpl
    open = true
    name = TASKS.id(tpl?.name) ?? ''
    mins = tpl ? tpl.durationMs / 60000 : 10
    value = tpl?.value ?? 1
    saveTemplate = false
    updateTemplate = false
    ambiguous = null
    choice = null
    if (!date) date = localDate(clock.now, s.settings.zone)
  }

  /** A saved task keeps its own time and points when only the name changes. */
  function suggest() {
    if (picked) return
    const d = taskDefaults(name)
    mins = d.minutes
    value = d.points
  }

  const params = $derived<StepParams>({ name, durationMs: Math.round(Number(mins) * 60_000), value: Number(value), templateId: picked?.id ?? null })
  const changed = $derived(!!picked && (TASKS.id(picked.name) !== name || picked.durationMs !== params.durationMs || picked.value !== params.value))

  /** Starts a saved task or a routine as it is, with one tap. */
  async function startNow(cmd: Parameters<typeof act>[0], message: string) {
    if (busy) return
    busy = true
    if (await act(cmd, message)) {
      open = false
      shown = null
    }
    busy = false
  }
  /** The routine whose steps are open: tapping one shows it before starting. */
  let shown = $state<string | null>(null)
  const total = (r: RoutineView) => r.steps.reduce((sum, x) => sum + x.durationMs, 0) / 60_000
  const asSaved = (tpl: TemplateView): StepParams => ({ name: tpl.name, durationMs: tpl.durationMs, value: tpl.value, templateId: tpl.id })

  async function submit() {
    busy = true
    feedback.message = null
    try {
      if (when === 'now') {
        await command({ type: 'startTask', childId, task: params, saveTemplate: !picked && saveTemplate, updateTemplate: !!picked && changed && updateTemplate })
        feedback.message = t('Task started.')
      } else {
        await command({ type: 'schedule', childId, kind: 'task', task: params, date, time, choice: choice ?? undefined, saveTemplate: !picked && saveTemplate, updateTemplate: !!picked && changed && updateTemplate })
        feedback.message = t('Task scheduled.')
      }
      feedback.kind = 'ok'
      open = false
      await refresh()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'timeAmbiguous') {
        ambiguous = (e.params?.options as number[]) ?? null
        feedback.message = t('That time happens twice on that day (clock change). Choose which one.')
      } else feedback.message = errorText(e)
      feedback.kind = 'error'
    } finally {
      busy = false
    }
  }
</script>

{#snippet routineEntry(r: RoutineView)}
  <li class="routine">
    <button class="start" aria-expanded={shown === r.id} onclick={() => (shown = shown === r.id ? null : r.id)}>
      <span>{shown === r.id ? '▾' : '▸'} {r.name}</span> <span class="muted small">{t('{n} steps', { n: r.steps.length })} · {total(r)} min</span>
    </button>
    {#if shown === r.id}
      <div class="preview">
        <ol>
          {#each r.steps as step, i (i)}
            <li><span>{step.icon} {step.name}</span> <span class="muted small">{step.durationMs / 60000} min · ±{step.value}</span></li>
          {/each}
        </ol>
        <p class="small muted">{t('Only the first step starts now.')}</p>
        <button class="primary" disabled={busyChild || busy} onclick={() => startNow({ type: 'startRoutine', childId, routineId: r.id }, t('Routine started.'))}>▶ {t('Start routine')}</button>
      </div>
    {/if}
  </li>
{/snippet}

{#snippet taskEntry(tpl: TemplateView)}
  <li>
    <button class="start" disabled={busyChild || busy} onclick={() => startNow({ type: 'startTask', childId, task: asSaved(tpl) }, t('Task started.'))}>
      <span>▶ {tpl.icon} {tpl.name}</span> <span class="muted small">{tpl.durationMs / 60000} min · ±{tpl.value}</span>
    </button>
    <button aria-label={t('Change or schedule {name}', { name: tpl.name })} onclick={() => pick(tpl)}>✎</button>
  </li>
{/snippet}

{#snippet entries(list: Entry[])}
  <ul class="starts">
    {#each list as e (e.ref)}
      {#if e.kind === 'routine'}{@render routineEntry(e.routine)}{:else}{@render taskEntry(e.task)}{/if}
    {/each}
  </ul>
{/snippet}

<section class="card start-card" bind:this={card} aria-labelledby="start-h">
  <div class="spread top">
    <h2 id="start-h">{organising ? t('Organise tasks') : t('Start or schedule a task')}</h2>
    {#if !organising && s.templates.length + s.routines.length > 1}<button onclick={organise}>⇅ {t('Organise')}</button>{/if}
  </div>
  {#if organising}
    <Organise onClose={() => show(false)} />
  {:else}
    {#if s.templates.length || s.routines.length}
      {#if shelf.loose.length}{@render entries(shelf.loose)}{/if}
      {#each shelf.groups as g (g.id)}
        <section class="group" aria-label={g.name}>
          <button class="heading" aria-expanded={unfolded.includes(g.id)} onclick={() => fold(g.id)}>
            <span>{unfolded.includes(g.id) ? '▾' : '▸'} {g.name}</span> <span class="count">{g.entries.length}</span>
          </button>
          {#if unfolded.includes(g.id)}
            {#if g.entries.length}{@render entries(g.entries)}{:else}<p class="small muted">{t('Nothing here yet. Use Organise to put tasks in this group.')}</p>{/if}
          {/if}
        </section>
      {/each}
    {:else}
      <p class="small muted">{t('Save a task or a routine to start it here with one tap.')}</p>
    {/if}
    <div class="row">
      <button class={{ primary: !picked && open }} onclick={() => pick(null)}>＋ {t('New task')}</button>
    </div>

    {#if open}
      <div class="form">
        <div class="field-row">
          <div><label for="st-name">{t('Task')}</label><TaskPicker id="st-name" bind:value={name} onpick={suggest} /></div>
        </div>
        <p class="small muted">{t('Is it not on the list? Use one of the missions and agree on what it is.')}</p>
        <div class="field-row">
          <div><label for="st-min">{t('Minutes')}</label><input id="st-min" type="number" min="0.5" step="0.5" bind:value={mins} /></div>
          <div><label for="st-val">{t('Points (win or lose)')}</label><input id="st-val" type="number" min="1" step="1" bind:value={value} /></div>
        </div>
        <p class="small muted">{t('On time {a} · late {b}, plus {b} for each extra duration started', { a: signed(Number(value) || 0), b: signed(-(Number(value) || 0)) })}</p>
        {#if picked && changed}
          <label class="opt"><input type="checkbox" bind:checked={updateTemplate} /> {t('Also update the saved task (otherwise only this time)')}</label>
        {:else if !picked}
          <label class="opt"><input type="checkbox" bind:checked={saveTemplate} /> {t('Save as a reusable task')}</label>
        {/if}
        <fieldset>
          <legend>{t('When')}</legend>
          <label class="opt"><input type="radio" name="when" checked={when === 'now'} onchange={() => (when = 'now')} /> {t('Now')}</label>
          <label class="opt"><input type="radio" name="when" checked={when === 'later'} onchange={() => (when = 'later')} /> {t('Date and time')}</label>
          {#if when === 'later'}
            <div class="field-row">
              <div><label for="st-date">{t('Date')}</label><input id="st-date" type="date" bind:value={date} /></div>
              <div><label for="st-time">{t('Time')}</label><input id="st-time" type="time" bind:value={time} /></div>
            </div>
            <p class="small muted">{t('Time zone: {zone}', { zone: s.settings.zone })}</p>
            {#if ambiguous}
              {#each ambiguous as opt (opt)}
                <label class="opt"><input type="radio" name="amb" checked={choice === opt} onchange={() => (choice = opt)} /> {timeOfDay(opt, s.settings.zone)} ({offsetLabel(opt, s.settings.zone)})</label>
              {/each}
            {/if}
          {/if}
        </fieldset>
        {#if when === 'now' && busyChild}<p class="small points-neg">{t('The child already has an open task. Finish or cancel it first.')}</p>{/if}
        <div class="row">
          <button class="primary" onclick={submit} disabled={busy || !name || !(Number(mins) > 0) || !(Number(value) >= 1) || (when === 'now' && busyChild) || (when === 'later' && (!date || !time || (!!ambiguous && choice === null)))}>
            {when === 'now' ? t('Start') : t('Schedule this')}
          </button>
          <button onclick={() => (open = false)}>{t('Close')}</button>
        </div>
      </div>
    {/if}
  {/if}
</section>

<style>
  .start-card {
    scroll-margin-top: 10rem; /* below the menu, which stays on top */
  }
  .top {
    flex-wrap: nowrap;
    margin-bottom: 0.5rem;
  }
  .top h2 {
    margin: 0;
  }
  .top button {
    white-space: nowrap;
  }
  .group {
    margin-bottom: 0.5rem;
  }
  .heading {
    width: 100%;
    min-height: 52px;
    justify-content: space-between;
    text-align: left;
    font-weight: 700;
    background: var(--bg);
  }
  .count {
    min-width: 1.7rem;
    padding: 0.1rem 0.4rem;
    border-radius: 999px;
    background: var(--line);
    text-align: center;
    font-size: 0.88rem;
  }
  .group > :global(.starts) {
    margin: 0.5rem 0 0.75rem 0.4rem;
    padding-left: 0.6rem;
    border-left: 3px solid var(--line);
  }
  .starts {
    list-style: none;
    margin: 0 0 0.75rem;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
  .starts > li {
    display: flex;
    gap: 0.5rem;
  }
  .starts > .routine {
    flex-direction: column;
  }
  .preview {
    padding: 0 0.75rem 0.5rem;
  }
  .preview ol {
    margin: 0 0 0.4rem;
    padding-left: 1.3rem;
  }
  .preview li {
    padding: 0.3rem 0;
  }
  .start {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    text-align: left;
  }
  .start .muted {
    white-space: nowrap;
  }
  .form {
    margin-top: 0.75rem;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: 10px;
    margin: 0.75rem 0;
  }
  .opt {
    font-weight: 400;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 44px;
    margin: 0;
  }
  .opt input {
    width: auto;
    min-height: auto;
  }
</style>
