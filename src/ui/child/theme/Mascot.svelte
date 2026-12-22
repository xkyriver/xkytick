<script lang="ts">
  import Friend, { type Kind, type Mood } from './Friend.svelte'
  import Anime, { type AnimeKind } from './Anime.svelte'
  import Hunter from './Hunter.svelte'
  import { isAnime, isHunter, look, type AnimeTheme, type HunterTheme, type Theme } from '../../../lib/theme.svelte'

  let { mood = 'hello', size = 84, theme = look.theme }: { mood?: Mood; size?: number; theme?: Theme } = $props()
  const KIND: Record<Exclude<Theme, AnimeTheme | HunterTheme>, Kind> = { space: 'alien', sea: 'octopus', forest: 'fox', dinos: 'dino', plain: 'clock' }
  const HERO: Record<AnimeTheme, AnimeKind> = { ninja: 'ninja', sakura: 'sakura', mecha: 'pilot', magic: 'mage' }
</script>

<svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">{#if isHunter(theme)}<Hunter who={theme} {mood} bust />{:else if isAnime(theme)}<Anime kind={HERO[theme]} {mood} />{:else}<Friend kind={KIND[theme]} {mood} />{/if}</svg>
