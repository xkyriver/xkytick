<script lang="ts">
  // The app's routines and the family's own, in use or not, each with everything it has inside.
  import { app } from '../../lib/store.svelte'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { ROUTINES, TASKS, taskDefaults, taskIcon } from '../../lib/catalogue'
  import { APP_ROUTINES, appRoutine } from '../../lib/starters'
  import type { ParentState, RoutineView, StepParams, TemplateView } from '../../lib/protocol'
  import { act } from './act.svelte'
  import Boards from './Boards.svelte'
  import TaskPicker from './TaskPicker.svelte'

  const s = $derived(app.state as ParentState)

  /** The app's routines this family never used are only in the app: they have no id yet. */
  type Entry = Omit<RoutineView, 'id' | 'version'> & { id: string | null; key: string }
  const entry = (r: RoutineView): Entry => ({ ...r, key: r.id })
  const kept = $derived(new Set([...s.routines, ...s.unused.routines].map((r) => r.starter)))
  const unusedAll = $derived<Entry[]>([
    ...APP_ROUTINES.filter((id) => !kept.has(id)).map((id) => ({
      id: null,
      key: id,
      name: ROUTINES.name(id, i18n.lang),
      steps: appRoutine(id)!.map((x) => ({ ...x, name: TASKS.name(x.name, i18n.lang), icon: taskIcon(x.name) })),
      starter: id,
      changed: false,
    })),
    ...s.unused.routines.map(entry),
  ].sort((a, b) => Number(a.starter !== null) - Number(b.starter !== null) || a.name.localeCompare(b.name, i18n.lang, { numeric: true })))
  const sum = (steps: StepParams[], of: 'durationMs' | 'value') => steps.reduce((n, x) => n + x[of], 0)

  let deleting = $state<string | null>(null)

  type Step = { name: string; mins: number; value: number; templateId: string | null }
  let rt = $state<{ id?: string; name: string; steps: Step[] } | null>(null)
  const toStep = (p: StepParams): Step => ({ name: TASKS.id(p.name) ?? '', mins: p.durationMs / 60000, value: p.value, templateId: p.templateId ?? null })
  function edit(r?: Entry) {
    rt = r?.id ? { id: r.id, name: ROUTINES.id(r.name) ?? '', steps: r.steps.map(toStep) } : { name: '', steps: [] }
  }
  function addStep(x?: TemplateView) {
    rt?.steps.push(x ? { name: TASKS.id(x.name) ?? '', mins: x.durationMs / 60000, value: x.value, templateId: x.id } : { name: '', mins: 5, value: 1, templateId: null })
  }
  function suggest(x: Step) {
    const d = taskDefaults(x.name)
    x.mins = d.minutes
    x.value = d.points
  }
  function move(i: number, d: number) {
    if (!rt) return
    const j = i + d
    if (j < 0 || j >= rt.steps.length) return
    const [x] = rt.steps.splice(i, 1)
    rt.steps.splice(j, 0, x)
  }
  async function save() {
    if (!rt) return
    const steps = rt.steps.map((x) => ({ name: x.name, durationMs: Math.round(Number(x.mins) * 60000), value: Number(x.value), templateId: x.templateId }))
    if (await act({ type: 'saveRoutine', id: rt.id, name: rt.name, steps }, t('Saved.'))) rt = null
  }
</script>

{#snippet about(r: Entry)}
  <p class="head">
    <strong>{r.name}</strong>
    <span class={['badge', r.starter ? 'muted' : 'own']}>{!r.starter ? t('Made by you') : r.changed ? t('From the app · changed') : t('From the app')}</span>
  </p>
  <p class="small">{#each r.steps as x, i (i)}{i ? ' → ' : ''}<span class="step">{x.icon} {x.name}</span>{/each}</p>
  <p class="small muted">{t('{n} steps', { n: r.steps.length })} · {sum(r.steps, 'durationMs') / 60000} min · ±{sum(r.steps, 'value')}</p>
{/snippet}
{#snippet reset(r: Entry)}
  {#if r.changed && r.id}<button aria-label={`${t('Back to the original')}: ${r.name}`} onclick={() => act({ type: 'resetRoutine', id: r.id! }, t('{name}: as the app made it.', { name: r.name }))}>↺ {t('Back to the original')}</button>{/if}
{/snippet}
{#snippet form()}
  {#if rt}
    <div class="form">
      <label for="rt-name">{t('Routine name')}</label>
      <select id="rt-name" bind:value={rt.name}>
        <option value="" disabled>{t('Choose')}</option>
        {#each ROUTINES.ids as x (x)}<option value={x}>{ROUTINES.name(x, i18n.lang)}</option>{/each}
      </select>
      <ol>
        {#each rt.steps as st, i (i)}
          <li>
            <label for="s-name-{i}">{t('Task')}</label><TaskPicker id="s-name-{i}" bind:value={st.name} onpick={() => suggest(st)} />
            <div class="field-row">
              <div><label for="s-min-{i}">{t('Minutes')}</label><input id="s-min-{i}" type="number" min="0.5" step="0.5" bind:value={st.mins} /></div>
              <div><label for="s-val-{i}">{t('Points')}</label><input id="s-val-{i}" type="number" min="1" step="1" bind:value={st.value} /></div>
            </div>
            <div class="row">
              <button onclick={() => move(i, -1)} disabled={i === 0} aria-label={t('Move up')}>↑</button>
              <button onclick={() => move(i, 1)} disabled={i === rt.steps.length - 1} aria-label={t('Move down')}>↓</button>
              <button class="link" onclick={() => rt!.steps.splice(i, 1)}>{t('Remove step')}</button>
            </div>
          </li>
        {/each}
      </ol>
      <div class="row">
        <button onclick={() => addStep()}>＋ {t('Step')}</button>
        {#each s.templates as x (x.id)}<button onclick={() => addStep(x)}>＋ {x.icon} {x.name}</button>{/each}
      </div>
      <div class="row end"><button class="primary" onclick={save} disabled={!rt.name || rt.steps.length === 0 || rt.steps.some((x) => !x.name)}>{t('Save')}</button><button onclick={() => (rt = null)}>{t('Cancel')}</button></div>
    </div>
  {/if}
{/snippet}

<Boards title={t('Routines')} nUsed={s.routines.length} nUnused={unusedAll.length}>
  {#snippet used()}
    <button onclick={() => edit()}>＋ {t('Create a routine')}</button>
    {#if rt && !rt.id}{@render form()}{/if}
    <ul>
      {#each s.routines.map(entry) as r (r.key)}
        <li>
          {@render about(r)}
          <div class="row">
            <button aria-label={`${t('Edit')}: ${r.name}`} onclick={() => edit(r)}>✎ {t('Edit')}</button>
            <button aria-label={`${t('Set aside')}: ${r.name}`} onclick={() => act({ type: 'archiveRoutine', id: r.id! }, t('{name}: set aside.', { name: r.name }))}>{t('Set aside')}</button>
            {@render reset(r)}
          </div>
          {#if rt && rt.id === r.id}{@render form()}{/if}
        </li>
      {:else}
        <li class="muted">{t('No routines in use. Choose some from the others or create one.')}</li>
      {/each}
    </ul>
  {/snippet}
  {#snippet unused()}
    <ul>
      {#each unusedAll as r (r.key)}
        <li>
          {@render about(r)}
          <div class="row">
            {#if deleting === r.key}
              <span class="small">{t('Delete it for good?')}</span>
              <button class="danger" onclick={() => ((deleting = null), act({ type: 'deleteRoutine', id: r.id! }, t('Deleted.')))}>{t('Yes')}</button>
              <button onclick={() => (deleting = null)}>{t('No')}</button>
            {:else}
              <button aria-label={`${t('Use')}: ${r.name}`} onclick={() => act(r.id ? { type: 'useRoutine', id: r.id } : { type: 'useRoutine', starter: r.starter! }, t('{name}: in use.', { name: r.name }))}>{t('Use')}</button>
              {@render reset(r)}
              {#if !r.starter}<button class="link" aria-label={`${t('Delete')}: ${r.name}`} onclick={() => (deleting = r.key)}>{t('Delete')}</button>{/if}
            {/if}
          </div>
        </li>
      {:else}
        <li class="muted">{t('Every routine is in use.')}</li>
      {/each}
    </ul>
  {/snippet}
</Boards>

<style>
  p {
    margin: 0 0 0.3rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.5rem;
    align-items: center;
  }
  .own {
    color: var(--brand);
  }
  .step {
    white-space: nowrap;
  }
  .form {
    margin: 0.6rem 0;
    padding: 0.2rem 0.8rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  ol {
    padding-left: 1.3rem;
  }
  .end {
    margin-top: 0.75rem;
  }
</style>
