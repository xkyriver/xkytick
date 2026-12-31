<script lang="ts">
  // Every task there is, in use or not. A task set aside keeps the minutes and points the parent gave it.
  import { app } from '../../lib/store.svelte'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { TASKS, TASK_GROUPS, searchTasks, taskIcon } from '../../lib/catalogue'
  import { stepOf } from '../../lib/starters'
  import type { ParentState, TemplateView } from '../../lib/protocol'
  import { act } from './act.svelte'
  import Boards from './Boards.svelte'

  const s = $derived(app.state as ParentState)
  const inUse = $derived(new Set(s.templates.map((x) => TASKS.id(x.name))))
  const aside = $derived(new Map(s.unused.templates.map((x) => [TASKS.id(x.name), x])))
  /** Routines in use that have the task: they keep it even when it is set aside. */
  const routinesWith = (id: string) => s.routines.filter((r) => r.steps.some((x) => TASKS.id(x.name) === id)).map((r) => r.name).join(', ')
  const groups = $derived(
    TASK_GROUPS.map((g) => ({
      key: g.ids[0],
      name: g.name(i18n.lang),
      tasks: g.ids.filter((id) => !inUse.has(id)).map((id) => ({ id, name: TASKS.name(id, i18n.lang), icon: taskIcon(id), where: routinesWith(id), ...(({ durationMs, value }) => ({ durationMs, value }))(aside.get(id) ?? stepOf(id)) })),
    })).filter((g) => g.tasks.length),
  )
  type Unused = (typeof groups)[number]['tasks'][number]
  const nUnused = $derived(groups.reduce((n, g) => n + g.tasks.length, 0))

  /** What the search shows: in use or not, together. The words stay on this device. */
  let query = $state('')
  const unusedById = $derived(new Map(groups.flatMap((g) => g.tasks).map((x) => [x.id, x])))
  const found = $derived(searchTasks(query, i18n.lang).map((id) => ({ id, used: s.templates.filter((x) => TASKS.id(x.name) === id), unused: unusedById.get(id) })))

  let edit = $state<{ id: string; name: string; mins: number; value: number } | null>(null)
  const open = (x: TemplateView) => (edit = { id: x.id, name: TASKS.id(x.name) ?? '', mins: x.durationMs / 60000, value: x.value })
  async function save() {
    if (!edit) return
    if (await act({ type: 'saveTemplate', id: edit.id, name: edit.name, durationMs: Math.round(Number(edit.mins) * 60000), value: Number(edit.value) }, t('Saved.'))) edit = null
  }
</script>

{#snippet inUseRow(x: TemplateView, inResults: boolean)}
  <li>
    <div class="spread">
      <span>{x.icon} <strong>{x.name}</strong> <span class="muted small info">{x.durationMs / 60000} min · ±{x.value}</span>{#if inResults}<br /><span class="small used">✓ {t('In use')}</span>{/if}</span>
      <span class="row">
        <button aria-label={`${t('Edit')}: ${x.name}`} onclick={() => open(x)}>✎</button>
        <button aria-label={`${t('Set aside')}: ${x.name}`} onclick={() => act({ type: 'archiveTemplate', id: x.id }, t('{name}: set aside.', { name: x.name }))}>{t('Set aside')}</button>
      </span>
    </div>
    {#if edit?.id === x.id && inResults === !!query.trim()}
      <div class="field-row">
        <div><label for="tp-min">{t('Minutes')}</label><input id="tp-min" type="number" min="0.5" step="0.5" bind:value={edit.mins} /></div>
        <div><label for="tp-val">{t('Points (win or lose)')}</label><input id="tp-val" type="number" min="1" step="1" bind:value={edit.value} /></div>
      </div>
      <p class="small muted">{t('Changing a saved task never changes tasks already given.')}</p>
      <div class="row"><button class="primary" onclick={save}>{t('Save')}</button><button onclick={() => (edit = null)}>{t('Cancel')}</button></div>
    {/if}
  </li>
{/snippet}
{#snippet unusedRow(x: Unused)}
  <li>
    <div class="spread">
      <span>
        {x.icon} <strong>{x.name}</strong> <span class="muted small info">{x.durationMs / 60000} min · ±{x.value}</span>
        {#if x.where}<br /><span class="muted small">{t('In the routine: {names}', { names: x.where })}</span>{/if}
      </span>
      <span class="row"><button aria-label={`${t('Use')}: ${x.name}`} onclick={() => act({ type: 'useTemplate', name: x.id }, t('{name}: in use.', { name: x.name }))}>{t('Use')}</button></span>
    </div>
  </li>
{/snippet}
{#snippet search()}
  <input type="search" class="search" bind:value={query} aria-label={t('Search tasks')} placeholder={`🔍 ${t('Search tasks')}`} autocomplete="off" />
{/snippet}
{#snippet results()}
  <ul aria-label={t('Results')}>
    {#each found as f (f.id)}
      {#each f.used as x (x.id)}{@render inUseRow(x, true)}{/each}
      {#if f.unused}{@render unusedRow(f.unused)}{/if}
    {/each}
  </ul>
  <p class="small muted" role="status">{found.length ? t('Tasks found: {n}', { n: found.length }) : t('No task found. Try another word, or use a mission.')}</p>
{/snippet}

<Boards title={t('Tasks')} nUsed={s.templates.length} {nUnused} {search} results={query.trim() ? results : undefined}>
  {#snippet used()}
    <ul>
      {#each s.templates as x (x.id)}
        {@render inUseRow(x, false)}
      {:else}
        <li class="muted">{t('No tasks in use. Choose some from the others.')}</li>
      {/each}
    </ul>
  {/snippet}
  {#snippet unused()}
    {#each groups as g (g.key)}
      <details>
        <summary>{g.name} <span class="muted small">({g.tasks.length})</span></summary>
        <ul>
          {#each g.tasks as x (x.id)}
            {@render unusedRow(x)}
          {/each}
        </ul>
      </details>
    {/each}
  {/snippet}
</Boards>

<style>
  .search {
    width: 100%;
    margin-bottom: 0.6rem;
  }
  .used {
    color: var(--green);
  }
  .info {
    white-space: nowrap;
  }
  summary {
    padding: 0.7rem 0;
    font-weight: 600;
    cursor: pointer;
  }
  details {
    border-bottom: 1px solid var(--line);
  }
  details ul {
    padding-left: 0.8rem;
  }
</style>
