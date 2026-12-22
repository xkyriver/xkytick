<script lang="ts">
  import Friend, { type Kind, type Mood } from './Friend.svelte'
  import { look, type Theme } from '../../../lib/theme.svelte'

  let { mood = 'hello', size = 84, theme = look.theme }: { mood?: Mood; size?: number; theme?: Theme } = $props()
  const KIND: Record<Theme, Kind> = { space: 'alien', sea: 'octopus', forest: 'fox', dinos: 'dino', plain: 'clock' }
</script>

<svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true"><Friend kind={KIND[theme]} {mood} /></svg>
