<script lang="ts">
  import { chooseTheme, look, THEMES, type Theme } from '../../lib/theme.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import Mascot from './theme/Mascot.svelte'
  import Scene from './theme/Scene.svelte'

  const names = $derived<Record<Theme, string>>({ space: t('Space'), sea: t('Sea'), forest: t('Forest'), dinos: t('Dinosaurs'), plain: t('Plain') })
</script>

<div class="grid" role="radiogroup" aria-label={t('Themes')}>
  {#each THEMES as th (th)}
    <button role="radio" aria-checked={look.theme === th} aria-label={names[th]} onclick={() => chooseTheme(th)}>
      <span class="view">
        {#if th === 'plain'}<Mascot theme="plain" size={84} />{:else}<Scene theme={th} />{/if}
      </span>
      <span class="name">{#if look.theme === th}✓ {/if}{names[th]}</span>
    </button>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.7rem;
  }
  button {
    flex-direction: column;
    padding: 0.4rem;
    border-width: 3px;
  }
  button[aria-checked='true'] {
    border-color: var(--brand);
  }
  .view {
    width: 100%;
    height: 112px;
    border-radius: 9px;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: var(--bg);
  }
  .name {
    font-weight: 700;
  }
</style>
