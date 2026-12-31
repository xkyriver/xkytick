<script lang="ts">
  // A ready-made phrase, or none. `value` is its id ('' for none).
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { NOTES, NOTE_GROUPS } from '../../lib/catalogue'

  let { id, label, value = $bindable() }: { id?: string; label?: string; value: string } = $props()
</script>

<select {id} aria-label={label} bind:value>
  <option value="">{t('No note')}</option>
  {#each NOTE_GROUPS as g (g.ids[0])}
    <optgroup label={g.name(i18n.lang)}>
      {#each g.ids as x (x)}<option value={x}>{NOTES.name(x, i18n.lang)}</option>{/each}
    </optgroup>
  {/each}
</select>
