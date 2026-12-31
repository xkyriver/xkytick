<svelte:options namespace="svg" />

<script lang="ts">
  // Original characters, each drawn in a 120 × 120 box. The mood changes only
  // the face, and no mood is sad: a lost point is never the friend's reproach.
  export type Kind = 'alien' | 'octopus' | 'fox' | 'dino' | 'clock' | 'fish' | 'hedgehog' | 'babydino' | 'rocket'
  export type Mood = 'hello' | 'happy' | 'calm'
  let { kind, mood = 'hello' }: { kind: Kind; mood?: Mood } = $props()
</script>

{#snippet face(x: number, y: number, gap: number)}
  {#if mood === 'happy'}
    <path d="M{x - gap - 6} {y} q6 -9 12 0 M{x + gap - 6} {y} q6 -9 12 0" fill="none" stroke="#1c2333" stroke-width="3.5" stroke-linecap="round" />
    <path d="M{x - 11} {y + 10} q11 17 22 0 z" fill="#1c2333" />
    <path d="M{x - 5} {y + 16.5} q5 -4 10 0 q-5 4 -10 0" fill="#ff8b8b" />
  {:else}
    <circle cx={x - gap} cy={y} r="7" fill="#fff" />
    <circle cx={x + gap} cy={y} r="7" fill="#fff" />
    <circle cx={x - gap + 1} cy={y + 1} r="4" fill="#1c2333" />
    <circle cx={x + gap + 1} cy={y + 1} r="4" fill="#1c2333" />
    <circle cx={x - gap + 2.4} cy={y - 0.6} r="1.4" fill="#fff" />
    <circle cx={x + gap + 2.4} cy={y - 0.6} r="1.4" fill="#fff" />
    <path d={mood === 'calm' ? `M${x - 6} ${y + 14} q6 4 12 0` : `M${x - 9} ${y + 12} q9 10 18 0`} fill="none" stroke="#1c2333" stroke-width="3.2" stroke-linecap="round" />
  {/if}
{/snippet}

{#if kind === 'alien'}
  <path d="M44 34 Q38 16 28 14 M76 34 Q82 16 92 14" fill="none" stroke="#5fae3b" stroke-width="5" stroke-linecap="round" />
  <circle cx="27" cy="13" r="7" fill="#ffd54a" /><circle cx="93" cy="13" r="7" fill="#ffd54a" />
  <ellipse cx="44" cy="110" rx="13" ry="7" fill="#5fae3b" /><ellipse cx="76" cy="110" rx="13" ry="7" fill="#5fae3b" />
  <path d="M22 76 Q6 70 8 54 M98 76 Q114 70 112 54" fill="none" stroke="#5fae3b" stroke-width="9" stroke-linecap="round" />
  <path d="M60 28 C92 28 100 54 100 74 C100 98 84 108 60 108 C36 108 20 98 20 74 C20 54 28 28 60 28" fill="#86d957" />
  <ellipse cx="60" cy="88" rx="22" ry="14" fill="#b9f08f" />
  {@render face(60, 57, 15)}
{:else if kind === 'octopus'}
  <path d="M26 74 Q10 88 18 104 Q28 108 28 96 M44 82 Q34 102 42 110 Q52 112 50 96 M76 82 Q86 102 78 110 Q68 112 70 96 M94 74 Q110 88 102 104 Q92 108 92 96" fill="none" stroke="#9a5fd0" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M60 10 C94 10 104 36 102 60 C101 82 88 92 60 92 C32 92 19 82 18 60 C16 36 26 10 60 10" fill="#b77be8" />
  <circle cx="34" cy="30" r="5" fill="#d3a6f5" /><circle cx="46" cy="21" r="3.5" fill="#d3a6f5" />
  <circle cx="33" cy="66" r="6" fill="#ff9fc0" opacity="0.7" /><circle cx="87" cy="66" r="6" fill="#ff9fc0" opacity="0.7" />
  {@render face(60, 52, 16)}
{:else if kind === 'fox'}
  <path d="M96 98 Q122 88 112 60 Q100 66 92 82 z" fill="#f08a34" /><path d="M112 60 Q100 66 101 74 Q110 74 112 60" fill="#fff" />
  <path d="M34 84 Q30 112 60 112 Q90 112 86 84 z" fill="#f08a34" /><path d="M46 92 Q48 112 60 112 Q72 112 74 92 z" fill="#fff" />
  <path d="M20 46 L22 8 L50 28 M100 46 L98 8 L70 28" fill="#f08a34" /><path d="M27 34 L28 18 L41 28 M93 34 L92 18 L79 28" fill="#5b3420" />
  <path d="M60 22 C90 22 104 42 104 56 C96 76 78 90 60 92 C42 90 24 76 16 56 C16 42 30 22 60 22" fill="#f7a04b" />
  <path d="M16 56 Q38 56 60 70 Q82 56 104 56 C96 76 78 90 60 92 C42 90 24 76 16 56" fill="#fff" />
  <ellipse cx="60" cy="68" rx="6" ry="4.5" fill="#1c2333" />
  {@render face(60, 50, 19)}
{:else if kind === 'dino'}
  <path d="M84 92 Q112 100 116 76 Q104 84 92 70 z" fill="#3fa796" />
  <path d="M36 18 l8 -14 l9 11 l9 -13 l9 13 l10 -8 l3 17 z" fill="#ffb03a" />
  <rect x="34" y="94" width="18" height="18" rx="8" fill="#3fa796" /><rect x="66" y="94" width="18" height="18" rx="8" fill="#3fa796" />
  <path d="M58 14 C88 14 98 34 96 58 C95 88 88 104 58 104 C30 104 22 88 22 58 C20 34 30 14 58 14" fill="#58c7b4" />
  <ellipse cx="58" cy="86" rx="22" ry="15" fill="#c8f2e6" />
  <path d="M26 74 q-10 2 -10 -8 M92 74 q10 2 10 -8" fill="none" stroke="#3fa796" stroke-width="7" stroke-linecap="round" />
  {@render face(58, 46, 16)}
{:else if kind === 'clock'}
  <path d="M38 102 l-8 12 M82 102 l8 12" stroke="#5f35b5" stroke-width="8" stroke-linecap="round" />
  <circle cx="32" cy="22" r="13" fill="#f2b632" /><circle cx="88" cy="22" r="13" fill="#f2b632" />
  <circle cx="60" cy="62" r="46" fill="#5f35b5" /><circle cx="60" cy="62" r="37" fill="#f6f4ee" />
  {@render face(60, 55, 14)}
{:else if kind === 'fish'}
  <path d="M88 60 L114 38 Q108 60 114 82 z" fill="#ff8a3d" />
  <path d="M8 60 Q34 24 66 32 Q92 40 96 60 Q92 80 66 88 Q34 96 8 60" fill="#ffab4a" />
  <path d="M52 32 Q46 60 52 90 L66 88 Q58 60 66 32 z" fill="#fff" />
  <circle cx="30" cy="54" r="7" fill="#fff" /><circle cx="29" cy="55" r="4" fill="#1c2333" />
  <path d="M18 68 q8 7 15 2" fill="none" stroke="#1c2333" stroke-width="3" stroke-linecap="round" />
{:else if kind === 'hedgehog'}
  <path d="M14 96 L18 78 L8 72 L22 62 L18 48 L34 48 L38 34 L52 42 L64 30 L72 44 L88 40 L88 56 L102 62 L94 74 L104 88 L98 98 z" fill="#7a5230" />
  <path d="M66 98 Q58 64 84 62 Q104 62 116 84 Q112 98 98 100 z" fill="#f3d2a4" />
  <circle cx="117" cy="84" r="5" fill="#1c2333" /><circle cx="92" cy="77" r="4" fill="#1c2333" />
  <path d="M94 90 q7 4 12 -1" fill="none" stroke="#1c2333" stroke-width="3" stroke-linecap="round" />
  <ellipse cx="40" cy="101" rx="9" ry="5" fill="#f3d2a4" /><ellipse cx="78" cy="102" rx="9" ry="5" fill="#f3d2a4" />
{:else if kind === 'babydino'}
  <path d="M26 112 Q18 78 34 62 Q60 48 86 62 Q102 78 94 112 z" fill="#fff6df" />
  <path d="M60 18 C82 18 90 34 88 50 C88 66 78 72 60 72 C42 72 32 66 32 50 C30 34 38 18 60 18" fill="#f58fa8" />
  <path d="M26 78 l11 -11 l9 11 l9 -11 l9 11 l9 -11 l9 11 l10 -9 L96 112 H24 z" fill="#fff6df" stroke="#e6d3a8" stroke-width="2" stroke-linejoin="round" />
  <circle cx="42" cy="96" r="5" fill="#9ed9c6" /><circle cx="76" cy="92" r="6" fill="#ffd27a" /><circle cx="60" cy="104" r="4" fill="#f5a7bb" />
  {@render face(60, 40, 13)}
{:else}
  <!-- The rocket of public/favicon.svg, standing up. -->
  <g transform="translate(-2 -4) scale(0.24)">
    <path d="M206 384 Q216 476 256 500 Q296 476 306 384 Z" fill="#ff8a2b" /><path d="M228 384 Q234 438 256 458 Q278 438 284 384 Z" fill="#ffe066" />
    <path d="M176 268 Q104 306 112 400 L190 362 Z M336 268 Q408 306 400 400 L322 362 Z" fill="#ff4f64" />
    <path d="M256 34 C334 96 356 188 350 270 Q346 340 316 388 H196 Q166 340 162 270 C156 188 178 96 256 34" fill="#fff" />
    <path d="M256 34 C294 64 318 102 333 144 H179 C194 102 218 64 256 34" fill="#ff4f64" /><path d="M190 366 H322 L312 392 H200 Z" fill="#c9d3ea" />
    <circle cx="256" cy="246" r="72" fill="#2bc4d8" /><circle cx="256" cy="246" r="54" fill="#fffdf4" />
    <path d="M238 248 L258 269 L292 226" fill="none" stroke="#1b2a6b" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" />
  </g>
{/if}
