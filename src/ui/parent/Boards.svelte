<script lang="ts">
  // «In use» and «Not in use»: side by side when there is room, one at a time on a phone.
  import type { Snippet } from 'svelte'
  import { t } from '../../lib/i18n/index.svelte'

  /** `results` takes the place of the two boards while the parent searches. */
  let { title, used, unused, nUsed, nUnused, search, results }: { title: string; used: Snippet; unused: Snippet; nUsed: number; nUnused: number; search?: Snippet; results?: Snippet } = $props()
  let shown = $state<'used' | 'unused'>('used')
</script>

<section class="card" aria-label={title}>
  <h2>{title}</h2>
  {@render search?.()}
  {#if results}<div class="board">{@render results()}</div>{/if}
  <!-- Kept while searching, so that the open categories stay open. -->
  <div class="both" hidden={!!results}>
  <div class="tabs" role="group" aria-label={title}>
    <button aria-pressed={shown === 'used'} onclick={() => (shown = 'used')}>{t('In use')} ({nUsed})</button>
    <button aria-pressed={shown === 'unused'} onclick={() => (shown = 'unused')}>{t('Not in use')} ({nUnused})</button>
  </div>
  <div class="boards">
    <div class={{ board: true, off: shown !== 'used' }}>
      <h3>{t('In use')} ({nUsed})</h3>
      {@render used()}
    </div>
    <div class={{ board: true, off: shown !== 'unused' }}>
      <h3>{t('Not in use')} ({nUnused})</h3>
      {@render unused()}
    </div>
  </div>
  </div>
</section>

<style>
  h2 {
    margin-top: 0;
  }
  h3 {
    display: none;
    margin: 0 0 0.4rem;
  }
  .tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem;
    margin-bottom: 0.6rem;
  }
  .tabs button {
    padding-inline: 0.4rem;
  }
  .tabs button[aria-pressed='true'] {
    background: var(--brand);
    border-color: var(--brand);
    color: var(--brand-ink);
  }
  .board {
    min-width: 0;
  }
  .off {
    display: none;
  }
  .board :global(ul) {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .board :global(li) {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }
  .board :global(li > .spread) {
    flex-wrap: nowrap;
  }
  .board :global(li > .spread > :first-child) {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .board :global(li > .spread > .row) {
    flex: none;
    flex-wrap: nowrap;
  }
  @media (min-width: 800px) {
    .tabs {
      display: none;
    }
    h3,
    .off {
      display: block;
    }
    .boards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.5rem;
    }
    .board + .board {
      border-left: 1px solid var(--line);
      padding-left: 1.5rem;
    }
  }
</style>
