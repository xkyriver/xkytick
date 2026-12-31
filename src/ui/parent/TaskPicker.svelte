<script lang="ts">
  // A task from the catalogue. `value` is its id.
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { TASKS, TASK_GROUPS, taskIcon } from '../../lib/catalogue'

  let { id, value = $bindable(), onpick }: { id: string; value: string; onpick?: (task: string) => void } = $props()
</script>

<select {id} bind:value onchange={() => onpick?.(value)}>
  <option value="" disabled>{t('Choose')}</option>
  {#each TASK_GROUPS as g (g.ids[0])}
    <optgroup label={g.name(i18n.lang)}>
      {#each g.ids as x (x)}<option value={x}>{taskIcon(x)} {TASKS.name(x, i18n.lang)}</option>{/each}
    </optgroup>
  {/each}
</select>
