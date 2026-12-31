<script lang="ts">
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { GUARDIANS, GUARDIAN_IDS, type GuardianId } from '../../../lib/guardians'
  import Guardian from '../../shared/Guardian.svelte'

  /** `taken`: guardians of the other children of the family. */
  let { value = $bindable(), taken }: { value: GuardianId | null; taken: GuardianId[] } = $props()
</script>

<div class="grid" role="radiogroup" aria-label={t('Guardian')}>
  {#each GUARDIAN_IDS as g (g)}
    <button type="button" role="radio" aria-checked={value === g} disabled={taken.includes(g)} onclick={() => (value = g)}>
      <Guardian id={g} size="100%" />
      <strong>{value === g ? '✓ ' : ''}{GUARDIANS[g].name}</strong>
      <span class="small muted">{taken.includes(g) ? t('Already chosen') : GUARDIANS[g].text[i18n.lang].gift}</span>
    </button>
  {/each}
</div>
{#if value}
  <p class="small"><strong>{GUARDIANS[value].name}, {GUARDIANS[value].text[i18n.lang].title}.</strong> {GUARDIANS[value].text[i18n.lang].story}</p>
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: 0.6rem;
    margin: 0.5rem 0;
  }
  button {
    justify-content: flex-start;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.4rem;
    border-width: 3px;
  }
  button[aria-checked='true'] {
    border-color: var(--brand);
  }
  button :global(.guardian) {
    aspect-ratio: 1;
    height: auto !important;
  }
</style>
