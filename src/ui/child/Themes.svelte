<script lang="ts">
  import { ANIME, HUNTERS, chooseTheme, look, type Theme } from '../../lib/theme.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import Mascot from './theme/Mascot.svelte'
  import Scene from './theme/Scene.svelte'

  const names = $derived<Record<Theme, string>>({ space: t('Space'), sea: t('Sea'), forest: t('Forest'), dinos: t('Dinosaurs'), plain: t('Plain'), ninja: t('Ninja'), sakura: t('Cherry blossom'), mecha: t('Robots'), magic: t('Magic'), portal: t('Portal'), eclipse: t('Eclipse'), storm: t('Storm') })
  const groups = $derived<[string, Theme[]][]>([
    [t('Little friends'), ['space', 'sea', 'forest', 'dinos']],
    [t('Anime'), [...ANIME]],
    [t('Dark anime'), [...HUNTERS]],
    [t('No drawings'), ['plain']],
  ])
</script>

<div role="radiogroup" aria-label={t('Themes')}>
  {#each groups as [title, themes] (title)}
    <h2>{title}</h2>
    <div class="grid">
      {#each themes as th (th)}
        <button role="radio" aria-checked={look.theme === th} aria-label={names[th]} onclick={() => chooseTheme(th)}>
          <span class="view">
            {#if th === 'plain'}<Mascot theme="plain" size={84} />{:else}<Scene theme={th} />{/if}
          </span>
          <span class="name">{look.theme === th ? '✓ ' : ''}{names[th]}</span>
        </button>
      {/each}
    </div>
  {/each}
</div>

<style>
  h2 {
    display: inline-block;
    font-size: 1.05rem;
    margin: 0.9rem 0 0.5rem;
    padding: 0.2rem 0.8rem;
    border-radius: 999px;
    background: var(--card);
    border: 1px solid var(--line);
  }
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
