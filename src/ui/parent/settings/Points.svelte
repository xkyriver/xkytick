<script lang="ts">
  import { app } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import { weekday } from '../../../lib/format'
  import type { ParentState, Policy, ResetMode } from '../../../lib/protocol'
  import { act } from '../act.svelte'
  import { resetModes } from './modes'

  const s = $derived(app.state as ParentState)

  // Policy
  let mode = $state<ResetMode>('permanent')
  let base = $state(0)
  let weekStart = $state(1)
  // The form restarts only when the saved rules change, not on every update of the family.
  const saved = $derived(JSON.stringify(s.settings.policy))
  $effect(() => {
    const p = JSON.parse(saved) as Policy
    mode = p.mode
    base = p.base
    weekStart = p.weekStart
  })
</script>

<section class="card" aria-labelledby="pol-h">
  <h2 id="pol-h">{t('Points over time')}</h2>
  {#each resetModes() as [m, label] (m)}
    <label class="opt"><input type="radio" name="mode" checked={mode === m} onchange={() => (mode = m)} /> {label}</label>
  {/each}
  {#if mode !== 'permanent'}
    <label for="pol-base">{t('Points after each reset')}</label>
    <input id="pol-base" type="number" step="1" bind:value={base} />
  {/if}
  {#if mode === 'weekly'}
    <label for="pol-ws">{t('Week starts on')}</label>
    <select id="pol-ws" bind:value={weekStart}>
      {#each [1, 2, 3, 4, 5, 6, 7] as d (d)}<option value={d}>{weekday(d)}</option>{/each}
    </select>
  {/if}
  <p class="small muted">{t('A reset never deletes the past. It only affects future boundaries.')}</p>
  <button class="primary" onclick={() => act({ type: 'setPolicy', mode, base: Math.round(Number(base)), weekStart: Number(weekStart) }, t('Saved.'))}>{t('Save')}</button>
</section>

<style>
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
