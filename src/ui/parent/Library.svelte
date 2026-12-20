<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import type { ParentState, RoutineView, StepParams, TemplateView } from '../../lib/protocol'
  import { act } from './act.svelte'
  import Feedback from './Feedback.svelte'

  const s = $derived(app.state as ParentState)

  // Template editor
  let tpl = $state<{ id?: string; name: string; icon: string; mins: number; value: number } | null>(null)
  function editTpl(x?: TemplateView) {
    tpl = x ? { id: x.id, name: x.name, icon: x.icon, mins: x.durationMs / 60000, value: x.value } : { name: '', icon: '⭐', mins: 5, value: 1 }
  }
  async function saveTpl() {
    if (!tpl) return
    const r = await act({ type: 'saveTemplate', id: tpl.id, name: tpl.name, icon: tpl.icon, durationMs: Math.round(Number(tpl.mins) * 60000), value: Number(tpl.value) }, t('Saved.'))
    if (r) tpl = null
  }

  // Routine editor
  type Step = { name: string; icon: string; mins: number; value: number; templateId: string | null }
  let rt = $state<{ id?: string; name: string; steps: Step[] } | null>(null)
  const toStep = (p: StepParams): Step => ({ name: p.name, icon: p.icon, mins: p.durationMs / 60000, value: p.value, templateId: p.templateId ?? null })
  function editRoutine(r?: RoutineView) {
    rt = r ? { id: r.id, name: r.name, steps: r.steps.map(toStep) } : { name: '', steps: [] }
  }
  function addStep(x?: TemplateView) {
    if (!rt) return
    rt.steps.push(x ? { name: x.name, icon: x.icon, mins: x.durationMs / 60000, value: x.value, templateId: x.id } : { name: '', icon: '⭐', mins: 5, value: 1, templateId: null })
  }
  function move(i: number, d: number) {
    if (!rt) return
    const j = i + d
    if (j < 0 || j >= rt.steps.length) return
    const [x] = rt.steps.splice(i, 1)
    rt.steps.splice(j, 0, x)
  }
  async function saveRoutine() {
    if (!rt) return
    const steps = rt.steps.map((x) => ({ name: x.name, icon: x.icon, durationMs: Math.round(Number(x.mins) * 60000), value: Number(x.value), templateId: x.templateId }))
    const r = await act({ type: 'saveRoutine', id: rt.id, name: rt.name, steps }, t('Saved.'))
    if (r) rt = null
  }

  async function example() {
    await act(
      {
        type: 'saveRoutine',
        name: t('Morning'),
        steps: [
          { name: t('Breakfast'), icon: '🥣', durationMs: 10 * 60000, value: 2 },
          { name: t('Brush teeth'), icon: '🪥', durationMs: 3 * 60000, value: 1 },
          { name: t('Get dressed'), icon: '👕', durationMs: 5 * 60000, value: 2 },
          { name: t('Pack the school bag'), icon: '🎒', durationMs: 5 * 60000, value: 1 },
        ],
      },
      t('Example routine created. Edit it as you like.'),
    )
  }
</script>

<h1>{t('Library')}</h1>
<Feedback />

<section class="card">
  <div class="spread"><h2>{t('Saved tasks')}</h2><button onclick={() => editTpl()}>＋ {t('New')}</button></div>
  <ul class="list">
    {#each s.templates as x (x.id)}
      <li class="spread">
        <span>{x.icon} <strong>{x.name}</strong> <span class="muted small">{x.durationMs / 60000} min · ±{x.value}</span></span>
        <span class="row"><button onclick={() => editTpl(x)}>{t('Edit')}</button><button class="link" onclick={() => act({ type: 'archiveTemplate', id: x.id })}>{t('Remove')}</button></span>
      </li>
    {:else}
      <li class="muted">{t('No saved tasks yet.')}</li>
    {/each}
  </ul>
  {#if tpl}
    <div class="card">
      <div class="field-row">
        <div style="flex: 0 0 5rem"><label for="tp-icon">{t('Icon')}</label><input id="tp-icon" bind:value={tpl.icon} maxlength="8" /></div>
        <div><label for="tp-name">{t('Name')}</label><input id="tp-name" bind:value={tpl.name} maxlength="60" /></div>
      </div>
      <div class="field-row">
        <div><label for="tp-min">{t('Minutes')}</label><input id="tp-min" type="number" min="0.5" step="0.5" bind:value={tpl.mins} /></div>
        <div><label for="tp-val">{t('Points (win or lose)')}</label><input id="tp-val" type="number" min="1" step="1" bind:value={tpl.value} /></div>
      </div>
      <p class="small muted">{t('Changing a saved task never changes tasks already given.')}</p>
      <div class="row"><button class="primary" onclick={saveTpl}>{t('Save')}</button><button onclick={() => (tpl = null)}>{t('Cancel')}</button></div>
    </div>
  {/if}
</section>

<section class="card">
  <div class="spread"><h2>{t('Routines')}</h2><span class="row"><button onclick={() => editRoutine()}>＋ {t('New')}</button>{#if s.routines.length === 0}<button onclick={example}>{t('Create the example routine')}</button>{/if}</span></div>
  <ul class="list">
    {#each s.routines as r (r.id)}
      <li class="spread">
        <span><strong>{r.name}</strong> <span class="muted small">{r.steps.map((x) => `${x.icon} ${x.name}`).join(' → ')}</span></span>
        <span class="row"><button onclick={() => editRoutine(r)}>{t('Edit')}</button><button class="link" onclick={() => act({ type: 'archiveRoutine', id: r.id })}>{t('Remove')}</button></span>
      </li>
    {:else}
      <li class="muted">{t('No routines yet.')}</li>
    {/each}
  </ul>
  {#if rt}
    <div class="card">
      <label for="rt-name">{t('Routine name')}</label>
      <input id="rt-name" bind:value={rt.name} maxlength="60" />
      <ol class="steps">
        {#each rt.steps as st, i (i)}
          <li>
            <div class="field-row">
              <div style="flex: 0 0 4.5rem"><label for="s-icon-{i}">{t('Icon')}</label><input id="s-icon-{i}" bind:value={st.icon} maxlength="8" /></div>
              <div><label for="s-name-{i}">{t('Name')}</label><input id="s-name-{i}" bind:value={st.name} maxlength="60" /></div>
              <div style="flex: 0 0 6rem"><label for="s-min-{i}">{t('Minutes')}</label><input id="s-min-{i}" type="number" min="0.5" step="0.5" bind:value={st.mins} /></div>
              <div style="flex: 0 0 6rem"><label for="s-val-{i}">{t('Points')}</label><input id="s-val-{i}" type="number" min="1" step="1" bind:value={st.value} /></div>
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
      <div class="row" style="margin-top: 0.75rem"><button class="primary" onclick={saveRoutine} disabled={!rt.name.trim() || rt.steps.length === 0}>{t('Save')}</button><button onclick={() => (rt = null)}>{t('Cancel')}</button></div>
    </div>
  {/if}
</section>

<style>
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .list li {
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--line);
  }
  .steps li {
    margin-bottom: 0.75rem;
  }
</style>
