<script lang="ts">
  // A task from the catalogue, from the list or by searching it. `value` is its id.
  import { tick } from 'svelte'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { TASKS, TASK_GROUPS, searchTasks, taskIcon } from '../../lib/catalogue'

  let { id, value = $bindable(), onpick }: { id: string; value: string; onpick?: (task: string) => void } = $props()

  let searching = $state(false)
  let query = $state('')
  let field = $state<HTMLInputElement>()
  let list = $state<HTMLSelectElement>()
  const found = $derived(searchTasks(query, i18n.lang))
  const SHOWN = 8

  async function toggle() {
    searching = !searching
    query = ''
    await tick()
    field?.focus()
  }
  async function pick(x: string) {
    value = x
    searching = false
    query = ''
    onpick?.(x)
    await tick()
    list?.focus()
  }
</script>

<div class="pick">
  <select {id} bind:this={list} bind:value onchange={() => onpick?.(value)}>
    <option value="" disabled>{t('Choose')}</option>
    {#each TASK_GROUPS as g (g.ids[0])}
      <optgroup label={g.name(i18n.lang)}>
        {#each g.ids as x (x)}<option value={x}>{taskIcon(x)} {TASKS.name(x, i18n.lang)}</option>{/each}
      </optgroup>
    {/each}
  </select>
  <button type="button" aria-expanded={searching} aria-label={t('Search tasks')} onclick={toggle}>🔍</button>
</div>
{#if searching}
  <input type="search" bind:this={field} bind:value={query} aria-label={t('Search tasks')} placeholder={t('Search tasks')} autocomplete="off" onkeydown={(e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (found[0]) pick(found[0])
    } else if (e.key === 'Escape') toggle()
  }} />
  {#if query.trim()}
    <div class="found" role="group" aria-label={t('Results')}>
      {#each found.slice(0, SHOWN) as x (x)}<button type="button" onclick={() => pick(x)}>{taskIcon(x)} {TASKS.name(x, i18n.lang)}</button>{/each}
    </div>
    <p class="small muted" role="status">{found.length ? (found.length > SHOWN ? t('{n} tasks found. Write more to narrow them down.', { n: found.length }) : '') : t('No task found. Try another word, or use a mission.')}</p>
  {/if}
{/if}

<style>
  .pick {
    display: flex;
    gap: 0.4rem;
  }
  .pick select {
    flex: 1;
    min-width: 0;
  }
  .pick button {
    flex: none;
  }
  input {
    margin-top: 0.4rem;
    width: 100%;
  }
  .found {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  p {
    margin: 0.3rem 0 0;
  }
</style>
