<svelte:options namespace="svg" />

<script lang="ts">
  // Original characters for teenagers: taller, sharper, with glowing energy.
  // `bust` is a round portrait in a 120 × 120 box (the greeting card); without it,
  // the whole figure, 120 × 240, for the background. Moods as in Friend: none is sad.
  import type { HunterTheme } from '../../../lib/theme.svelte'
  import type { Mood } from './Friend.svelte'

  let { who, mood = 'hello', bust = false }: { who: HunterTheme; mood?: Mood; bust?: boolean } = $props()
  const id = $props.id()

  interface Look {
    skin: string
    shade: string
    hair: string
    back: string
    shine: string
    coat: string
    dark: string
    trim: string
    glow: string
    sky: [string, string]
  }
  const LOOK: Record<HunterTheme, Look> = {
    portal: { skin: '#f3d6c6', shade: '#c99f95', hair: '#b9c8dc', back: '#6d7f9c', shine: '#f1f7ff', coat: '#22304d', dark: '#131c31', trim: '#37d5ff', glow: '#37d5ff', sky: ['#1d6fa8', '#081226'] },
    eclipse: { skin: '#f6d3c2', shade: '#c98f86', hair: '#a81e33', back: '#5c0f22', shine: '#f2586a', coat: '#2b1a26', dark: '#170d15', trim: '#ff7a3d', glow: '#ff8b3d', sky: ['#a8301f', '#1a080e'] },
    storm: { skin: '#c98f68', shade: '#99623f', hair: '#1f7a5c', back: '#0e4636', shine: '#55cfa0', coat: '#2a3138', dark: '#151a1f', trim: '#ffd24d', glow: '#ffe27a', sky: ['#3f6b5e', '#0a1416'] },
  }
  const c = $derived(LOOK[who])
</script>

{#snippet eye()}
  <path d="M42.5 50.5 L57 53.5 Q56 59 50.5 58.5 Q45 57.5 42.5 50.5 Z" fill="#fff" />
  <path d="M46.5 51.3 L54.5 53 Q54.5 58.6 50.5 58.5 Q46.5 57.5 46.5 51.3 Z" fill={c.glow} /><path d="M49.3 52 h2.6 v5 h-2.6 z" fill="#0d1526" /><circle cx="48.5" cy="53.5" r="1.1" fill="#fff" />
  <path d="M41 49 L57.5 53.3" stroke="#0d1526" stroke-width="2.4" stroke-linecap="round" />
{/snippet}

{#snippet portrait()}
  {#if who === 'eclipse'}
    <path d="M36 36 C24 60 28 92 20 120 H100 C92 92 96 60 84 36 Z" fill={c.back} />
  {:else}
    <path d="M37 52 L30 40 L36 28 L46 16 H74 L84 28 L90 40 L83 54 L78 60 H42 Z" fill={c.back} />
  {/if}
  <path d="M53 70 H67 V94 H53 Z" fill={c.shade} />
  <path d="M10 124 C12 102 28 96 47 90 L60 108 L73 90 C92 96 108 102 110 124 Z" fill={c.coat} />
  <path d="M47 90 L60 108 L73 90 L76 124 H44 Z" fill={c.dark} />
  <path d="M42 80 L52 88 L58 112 L42 104 L34 95 Z M78 80 L68 88 L62 112 L78 104 L86 95 Z" fill={c.coat} /><path d="M42 80 L52 88 L58 112 M78 80 L68 88 L62 112" fill="none" stroke={c.trim} stroke-width="1.8" />
  <path d="M22 104 L32 124 M98 104 L88 124" stroke={c.dark} stroke-width="3" />
  <path d="M39.5 48 q-4 -1 -3 5 q1 6 5 6 M80.5 48 q4 -1 3 5 q-1 6 -5 6" fill={c.shade} />
  <path d="M40 40 C39 56 45 69 60 81 C75 69 81 56 80 40 C79 24 41 24 40 40" fill={c.skin} />
  <path d="M40.5 46 Q60 38 79.5 46 C80 30 40 30 40.5 46 M80 44 C80 58 74 70 60 81 C68 70 73 60 74 46 Z" fill={c.shade} opacity="0.55" />
  {#if mood === 'happy'}
    <path d="M44 55 Q50.5 48.5 57 55.5 M63 55.5 Q69.5 48.5 76 55" fill="none" stroke="#0d1526" stroke-width="2.6" stroke-linecap="round" />
    <path d="M52.5 66 Q60 68.5 68 65 Q66.5 73.5 60 73 Q54 72.5 52.5 66" fill="#5c1a26" /><path d="M54 66.7 Q60 68.5 66.8 66.2 L66 68.6 Q60 70.5 54.8 68.7 Z" fill="#fff" />
  {:else}
    {@render eye()}<g transform="translate(120 0) scale(-1 1)">{@render eye()}</g>
    <path d="M43 45.5 L56 48.5 M77 45.5 L64 48.5" stroke={c.back} stroke-width="2.2" stroke-linecap="round" />
    <path d={mood === 'calm' ? 'M55.5 69.5 Q60 71 64.5 69.5' : 'M54.5 69 Q61 72.5 66.5 67.5'} fill="none" stroke="#5c1a26" stroke-width="1.7" stroke-linecap="round" />
  {/if}
  <path d="M60.5 57 L58.7 63 L61 63.5" fill="none" stroke={c.shade} stroke-width="1.3" stroke-linejoin="round" />
  {#if who === 'portal'}
    <path d="M36 50 L33 34 L42 20 L56 11 L72 12 L85 22 L88 38 L83 52 L80 40 L75 33 L70 46 L66 35 L57 52 L55 37 L46 47 L45 36 L40 42 Z" fill={c.hair} />
    <path d="M44 27 L58 17 L54 27 L70 18 L66 29 L80 27 L70 32 L58 31 L48 34 Z" fill={c.shine} /><path d="M70 46 L66 35 L72 26 L76 34 Z" fill={c.glow} />
  {:else if who === 'eclipse'}
    <path d="M35 74 C30 42 38 14 62 13 C84 13 91 42 85 74 L79 52 L76 36 L68 28 C66 40 54 48 43 50 L40 56 Z" fill={c.hair} />
    <path d="M43 34 C48 22 60 18 72 21 C62 24 54 30 47 40 Z" fill={c.shine} /><path d="M34 60 L30 92 L38 84 L37 104 L43 78 Z M86 60 L90 92 L82 84 L83 104 L77 78 Z" fill={c.hair} />
    <path d="M78 62 l3 8 l-3 5 l-3 -5 z" fill={c.glow} />
  {:else}
    <path d="M37 48 L34 36 L26 34 L36 26 L34 14 L46 18 L52 6 L61 15 L73 5 L75 17 L88 15 L84 27 L94 33 L85 38 L83 49 L79 38 L72 44 L69 35 L61 47 L58 35 L50 45 L47 36 L41 42 Z" fill={c.hair} />
    <path d="M46 28 L56 17 L55 27 L69 15 L67 27 L79 24 L72 31 L58 31 L48 35 Z" fill={c.shine} /><path d="M39 38 L81 38 L80.5 43 L39.5 43 Z" fill={c.dark} /><path d="M56 38.5 h8 v4 h-8 z" fill={c.trim} />
    <path d="M71 60 l5 -2 M71 64 l5 -1" stroke={c.shade} stroke-width="1.5" stroke-linecap="round" />
  {/if}
{/snippet}

{#if bust}
  <defs>
    <radialGradient id="{id}-sky" cy="0.4"><stop offset="0" stop-color={c.sky[0]} /><stop offset="1" stop-color={c.sky[1]} /></radialGradient>
    <clipPath id="{id}-round"><circle cx="60" cy="60" r="57" /></clipPath>
  </defs>
  <circle cx="60" cy="60" r="57" fill="url(#{id}-sky)" />
  <g clip-path="url(#{id}-round)">
    <path d="M8 96 L20 70 L16 66 L30 38 M112 96 L100 70 L104 66 L92 36" fill="none" stroke={c.glow} stroke-width="2.5" stroke-linejoin="round" opacity="0.7" />
    <g transform="translate(0 3)">{@render portrait()}</g>
  </g>
  <circle cx="60" cy="60" r="57" fill="none" stroke={c.glow} stroke-width="3" />
{:else}
  <!-- Long coat, open in front; the portrait goes on top at half size. -->
  <path d="M40 56 L20 176 L36 168 L44 190 L60 150 L76 190 L84 168 L100 176 L80 56 Z" fill={c.dark} />
  <path d="M46 116 H59 L58 220 H45 Z M61 116 H74 L75 220 H62 Z" fill="#0c111c" /><path d="M42 214 H59 V230 H38 Q37 222 42 214 M61 214 H78 Q83 222 82 230 H61 Z" fill={c.coat} /><path d="M40 226 H59 M61 226 H80" stroke={c.trim} stroke-width="1.6" />
  <path d="M42 56 H78 L76 122 H44 Z" fill={c.dark} /><path d="M44 106 H76 V113 H44 Z" fill="#0c111c" /><path d="M56 106 h8 v7 h-8 z" fill={c.trim} />
  <path d="M35 58 L47 58 L54 100 L44 178 L22 170 L34 104 Z M85 58 L73 58 L66 100 L76 178 L98 170 L86 104 Z" fill={c.coat} /><path d="M47 60 L54 100 L44 178 M73 60 L66 100 L76 178" fill="none" stroke={c.trim} stroke-width="1.8" />
  <path d="M35 57 L26 92 L22 122 L31 124 L38 96 L42 74 Z M85 57 L94 92 L98 122 L89 124 L82 96 L78 74 Z" fill={c.coat} /><path d="M23 114 L32 116 M97 114 L88 116" stroke={c.trim} stroke-width="2.4" />
  <circle cx="26" cy="128" r="5" fill={c.skin} /><circle cx="94" cy="128" r="5" fill={c.skin} />
  <circle cx="26" cy="130" r="13" fill={c.glow} opacity="0.28" /><circle cx="94" cy="130" r="13" fill={c.glow} opacity="0.28" /><path d="M26 142 L20 130 L25 132 L24 118 L31 130 L27 130 Z M94 142 L100 130 L95 132 L96 118 L89 130 L93 130 Z" fill={c.glow} />
  <g transform="translate(21 -4) scale(0.65)">{@render portrait()}</g>
{/if}
