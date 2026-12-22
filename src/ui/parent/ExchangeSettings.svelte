<script lang="ts">
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { duration, weekday } from '../../lib/format'
  import type { ParentState } from '../../lib/protocol'
  import { act } from './act.svelte'

  const rules = $derived((app.state as ParentState).settings.exchange)
  // The form restarts only when the saved rules change, not on every update of the family.
  const saved = $derived(JSON.stringify(rules))
  let enabled = $state(true)
  let minutes = $state(5)
  let days = $state<number[]>([])
  $effect(() => {
    const r = JSON.parse(saved) as typeof rules
    enabled = r.enabled
    minutes = r.minutesPerPoint
    days = r.days
  })
  const valid = $derived(Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 240 && (!enabled || days.length > 0))
</script>

<section class="card" aria-labelledby="exc-h">
  <h2 id="exc-h">{t('Exchange points for time')}</h2>
  <label class="opt"><input type="checkbox" bind:checked={enabled} /> {t('The child may exchange')}</label>
  {#if enabled}
    <label for="exc-min">{t('Minutes for each point')}</label>
    <input id="exc-min" type="number" min="1" max="240" step="1" bind:value={minutes} />
    {#if valid}<p class="small muted">{t('10 points = {time}', { time: duration(10 * Number(minutes)) })}</p>{/if}
    <fieldset>
      <legend>{t('Days on which the child may exchange')}</legend>
      {#each [1, 2, 3, 4, 5, 6, 7] as d (d)}
        <label class="opt"><input type="checkbox" checked={days.includes(d)} onchange={() => (days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} /> {weekday(d)}</label>
      {/each}
    </fieldset>
    {#if days.length === 0}<p class="small points-neg">{t('Choose at least one day.')}</p>{/if}
    <p class="small muted">{t('The child decides alone and you get an alert. You can undo an exchange in Points.')}</p>
  {/if}
  <button class="primary" disabled={!valid} onclick={() => act({ type: 'setExchange', enabled, minutesPerPoint: Number(minutes), days }, t('Saved.'))}>{t('Save')}</button>
</section>

<style>
  fieldset {
    border: 1px solid var(--line);
    border-radius: 10px;
    margin: 0.75rem 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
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
