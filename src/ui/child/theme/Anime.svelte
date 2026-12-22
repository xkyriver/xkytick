<svelte:options namespace="svg" />

<script lang="ts">
  // Original characters in an anime style, for older children. Same rules as
  // Friend: a 120 × 120 box, the mood changes only the face, and none is sad.
  import type { Mood } from './Friend.svelte'

  export type AnimeKind = 'ninja' | 'sakura' | 'pilot' | 'mage' | 'mecha' | 'kitsune' | 'owl'
  let { kind, mood = 'hello' }: { kind: AnimeKind; mood?: Mood } = $props()

  const INK = '#1b1a2e'
  const EYES: Partial<Record<AnimeKind, [dark: string, light: string]>> = {
    ninja: ['#8a1f2b', '#ff7a5c'],
    sakura: ['#5a2f8f', '#c58bff'],
    pilot: ['#0d5f73', '#53e0e6'],
    mage: ['#8a5a00', '#ffd24d'],
  }
  const eye = $derived(EYES[kind] ?? [INK, INK])
</script>

{#snippet legs(cloth: string, shoe: string)}
  <path d="M47 98 H59 V110 H47 Z M61 98 H73 V110 H61 Z" fill={cloth} />
  <path d="M44 109 H59 V116 H43 Q42 111 44 109 M61 109 H76 Q78 111 77 116 H61 Z" fill={shoe} />
{/snippet}

{#snippet head(skin: string, shade: string)}
  <path d="M54 70 H66 V82 H54 Z" fill={shade} />
  <path d="M33 50 q-6 0 -5 7 q1 6 8 5 M87 50 q6 0 5 7 q-1 6 -8 5" fill={skin} />
  <path d="M33 42 C32 60 43 72 60 79 C77 72 88 60 87 42 C86 24 34 24 33 42" fill={skin} />
  <path d="M34 48 C38 42 50 47 60 47 C70 47 82 42 86 48 C86 36 34 36 34 48" fill={shade} />
{/snippet}

{#snippet face()}
  <path d="M39 65 l3 -3 M43 65 l3 -3 M74 65 l3 -3 M78 65 l3 -3" stroke="#f0788a" stroke-width="1.4" stroke-linecap="round" />
  {#if mood === 'happy'}
    <path d="M39 58 Q46 48 53 58 M67 58 Q74 48 81 58" fill="none" stroke={INK} stroke-width="3" stroke-linecap="round" />
    <path d="M52 65 Q60 68 68 65 Q67 75 60 75 Q53 75 52 65" fill="#8c2f3f" /><path d="M55 72 Q60 69 65 72 Q60 77 55 72" fill="#ff8b8b" />
  {:else}
    {#each [46, 74] as x (x)}
      <path d="M{x - 7} 52 Q{x} 45 {x + 7} 52 L{x + 5} 62 Q{x} 66 {x - 5} 62 Z" fill="#fff" />
      <ellipse cx={x} cy="56" rx="5" ry="7" fill={eye[0]} /><ellipse cx={x} cy="59" rx="3.8" ry="3.8" fill={eye[1]} /><ellipse cx={x} cy="55" rx="2.2" ry="3" fill={INK} />
      <circle cx={x - 2} cy="52.5" r="2" fill="#fff" /><circle cx={x + 2.2} cy="60" r="1.1" fill="#fff" />
      <path d="M{x - 8} 53 Q{x} 43.5 {x + 8} 53" fill="none" stroke={INK} stroke-width="2.8" stroke-linecap="round" />
    {/each}
    {#if mood === 'calm'}<path d="M56 70 Q60 72.5 64 70" fill="none" stroke={INK} stroke-width="1.9" stroke-linecap="round" />
    {:else}<path d="M54 68.5 Q60 74.5 66 68.5" fill="none" stroke={INK} stroke-width="1.9" stroke-linecap="round" />{/if}
  {/if}
{/snippet}

{#if kind === 'ninja'}
  <path d="M74 80 Q96 74 116 84 Q104 86 110 94 Q92 88 74 88 Z" fill="#c4283c" /><path d="M74 84 Q92 84 104 98 Q92 96 90 102 Q84 92 70 88 Z" fill="#e8434f" />
  {@render legs('#2b3260', '#161a38')}
  <path d="M47 80 L34 97 L40 101 L50 90 M73 80 L87 96 L81 101 L70 90" fill="#343c74" /><circle cx="37" cy="100" r="4.5" fill="#ffd9bd" /><circle cx="84" cy="100" r="4.5" fill="#ffd9bd" />
  <path d="M46 78 H74 L77 101 H43 Z" fill="#343c74" /><path d="M52 78 L60 90 L68 78 Z" fill="#cfd5f5" /><path d="M43 93 H77 V98 H43 Z" fill="#c4283c" />
  <path d="M24 52 L16 38 L26 38 L18 22 L32 25 L32 8 L46 16 L56 1 L64 14 L80 3 L82 18 L98 12 L94 28 L106 28 L96 41 L102 54 L88 58 H32 Z" fill="#1d2350" />
  {@render head('#ffdcc2', '#f2b795')}
  {@render face()}
  <path d="M29 54 L24 34 L35 20 L50 14 L74 13 L90 26 L95 38 L90 55 L86 40 L80 49 L74 35 L66 50 L59 34 L49 48 L45 36 L37 50 L35 40 Z" fill="#2f3a80" />
  <path d="M42 24 L50 18 L48 28 L60 17 L58 27 L72 18 L69 28 L82 24 L76 31 L66 29 L56 32 L48 30 L38 34 Z" fill="#5665c4" />
  <path d="M42 77 Q60 88 78 77 L80 85 Q60 96 40 85 Z" fill="#e8434f" /><path d="M42 80 Q60 91 78 80" fill="none" stroke="#c4283c" stroke-width="1.5" />
{:else if kind === 'sakura'}
  <path d="M78 14 C112 4 120 44 104 78 Q100 92 88 96 C98 74 98 48 78 32 Z" fill="#33203f" /><path d="M90 20 C108 24 108 52 100 74 C100 50 98 34 84 24 Z" fill="#5d3c74" />
  {@render legs('#f3d9d0', '#8c2f3f')}
  <path d="M46 78 L28 97 L41 104 L52 90 M74 78 L92 97 L79 104 L68 90" fill="#ffd3e0" /><circle cx="36" cy="103" r="4" fill="#ffe0cd" /><circle cx="84" cy="103" r="4" fill="#ffe0cd" />
  <path d="M47 78 H73 L82 106 H38 Z" fill="#ffb3cb" /><path d="M43 95 H77 L82 107 H38 Z" fill="#c9385f" /><path d="M42 89 H78 V97 H42 Z" fill="#8c2f6b" /><path d="M50 78 L62 90 L70 78 L64 78 L60 83 L56 78 Z" fill="#fff" />
  <circle cx="46" cy="101" r="1.8" fill="#ffd3e0" /><circle cx="60" cy="102" r="1.8" fill="#ffd3e0" /><circle cx="73" cy="101" r="1.8" fill="#ffd3e0" />
  <path d="M28 74 C20 30 36 10 60 10 C84 10 100 30 92 74 L82 66 H38 Z" fill="#33203f" />
  {@render head('#ffe3d3', '#f6bfa8')}
  {@render face()}
  <path d="M30 76 C24 34 38 13 60 13 C82 13 96 34 90 76 L84 48 Q79 46 77 38 L73 49 Q64 47 62 36 L57 49 Q48 47 47 38 L42 49 L36 48 Z" fill="#4a2f5e" />
  <path d="M39 30 Q58 16 81 30 Q78 34 76 31 Q60 23 43 34 Z" fill="#8662a3" />
  <path d="M80 14 L94 4 L92 18 L102 24 L88 28 Z" fill="#f04f78" /><circle cx="86" cy="18" r="4.5" fill="#ffd24d" />
  <g fill="#ffc2d6"><circle cx="35" cy="29" r="4" /><circle cx="42" cy="26" r="4" /><circle cx="35" cy="21" r="4" /><circle cx="42" cy="19" r="3.6" /><circle cx="46" cy="22" r="3.2" /></g><circle cx="39" cy="24" r="2.6" fill="#ffe28a" />
{:else if kind === 'pilot'}
  {@render legs('#e8edf5', '#e4572e')}
  <path d="M46 79 L32 96 L39 102 L51 90 M74 79 L88 96 L81 102 L69 90" fill="#e8edf5" /><path d="M35 92 l7 6 M85 92 l-7 6" stroke="#e4572e" stroke-width="3" /><circle cx="35" cy="101" r="4.5" fill="#2c3550" /><circle cx="85" cy="101" r="4.5" fill="#2c3550" />
  <path d="M45 78 H75 L78 101 H42 Z" fill="#e8edf5" /><path d="M45 78 H53 L57 101 H42 Z M75 78 H67 L63 101 H78 Z" fill="#e4572e" /><circle cx="60" cy="90" r="4" fill="#53e0e6" /><path d="M50 77 H70 L67 82 H53 Z" fill="#2c3550" />
  <path d="M27 60 L20 44 L28 44 L22 28 L36 25 L42 10 L56 14 L70 5 L76 17 L94 16 L91 30 L102 36 L94 46 L96 60 Z" fill="#a8431c" />
  {@render head('#f0c39c', '#d99a70')}
  {@render face()}
  <path d="M30 57 L26 36 L40 19 L62 12 L84 20 L95 38 L90 57 L85 40 L74 47 L77 36 L62 48 L64 35 L48 47 L49 37 L38 45 L35 40 Z" fill="#e9702d" />
  <path d="M42 27 L60 17 L56 26 L76 21 L70 29 L84 31 L70 33 L54 31 L40 36 Z" fill="#ffab5e" />
  <path d="M27 50 C24 8 96 8 93 50" fill="none" stroke="#2c3550" stroke-width="4.5" /><rect x="21" y="45" width="13" height="19" rx="5" fill="#2c3550" /><rect x="86" y="45" width="13" height="19" rx="5" fill="#2c3550" /><circle cx="27" cy="54" r="3" fill="#53e0e6" /><circle cx="93" cy="54" r="3" fill="#53e0e6" />
  <path d="M28 63 Q32 74 45 73" fill="none" stroke="#2c3550" stroke-width="2.4" stroke-linecap="round" /><circle cx="46" cy="73" r="2.6" fill="#2c3550" />
{:else if kind === 'mage'}
  <path d="M46 78 C28 86 22 102 18 114 H102 C98 102 92 86 74 78 Z" fill="#3b2a80" />
  {@render legs('#d9d3f5', '#241a55')}
  <path d="M46 78 H74 L77 103 H43 Z" fill="#efeaff" /><path d="M57 82 H63 V103 H57 Z" fill="#c8b8ff" />
  <path d="M46 77 C32 84 28 100 26 112 L42 110 L52 82 Z M74 77 C88 84 92 100 94 112 L78 110 L68 82 Z" fill="#6247c7" /><path d="M26 112 L42 110 L43 106 L27 108 Z M94 112 L78 110 L77 106 L93 108 Z" fill="#ffd24d" />
  <path d="M99 112 L104 62" stroke="#8a5a34" stroke-width="3.4" stroke-linecap="round" /><path d="M105 40 l4 9 l10 1 l-7.5 7 l2 10 l-8.5 -5 l-8.5 5 l2 -10 l-7.5 -7 l10 -1 z" fill="#ffd24d" /><circle cx="100" cy="93" r="4.5" fill="#ffdcc2" />
  <path d="M28 64 C16 36 30 9 60 9 C90 9 104 36 92 64 L82 60 H38 Z" fill="#9aa3cf" />
  {@render head('#ffe0cc', '#f0b99c')}
  {@render face()}
  <path d="M29 62 C22 32 36 12 56 12 C57 5 66 3 70 8 C66 8 65 10 66 12 C88 14 98 36 91 62 C90 50 86 43 80 38 C80 45 75 49 69 49 C72 44 71 39 68 35 C64 45 54 50 44 48 C48 44 49 40 49 36 C40 41 33 50 29 62 Z" fill="#dfe4fb" />
  <path d="M38 34 C44 22 56 18 68 20 C60 22 54 26 50 32 C46 31 42 32 38 34 M72 22 C80 25 85 31 87 38 C82 33 77 31 73 31 Z" fill="#fff" />
  <path d="M46 76 Q60 86 74 76 L77 82 Q60 93 43 82 Z" fill="#6247c7" /><circle cx="60" cy="86" r="4" fill="#ffd24d" /><circle cx="60" cy="86" r="2" fill="#53b8ff" />
{:else if kind === 'mecha'}
  <path d="M38 78 H54 V108 H34 Z M66 78 H82 L86 108 H66 Z" fill="#3b3560" /><path d="M30 102 Q42 96 55 102 V116 H26 Z M65 102 Q78 96 90 102 L94 116 H65 Z" fill="#23b39b" /><path d="M36 86 H54 V91 H35 Z M66 86 H84 L85 91 H66 Z" fill="#b6f36a" />
  <path d="M14 50 H28 V82 H14 Z M92 50 H106 V82 H92 Z" fill="#3b3560" /><rect x="7" y="76" width="25" height="22" rx="9" fill="#23b39b" /><rect x="88" y="76" width="25" height="22" rx="9" fill="#23b39b" /><path d="M12 86 H27 M93 86 H108" stroke="#0f7a6b" stroke-width="3" stroke-linecap="round" />
  <path d="M34 40 Q60 32 86 40 L84 70 Q60 92 36 70 Z" fill="#23b39b" /><path d="M36 60 Q60 78 84 60 L84 70 Q60 92 36 70 Z" fill="#17937f" /><path d="M46 82 H74 V88 H46 Z" fill="#3b3560" />
  <circle cx="60" cy="57" r="11" fill="#3b3560" /><path d="M62 48 L54 59 H60 L58 67 L67 55 H61 Z" fill="#b6f36a" />
  <circle cx="21" cy="46" r="15" fill="#5bdcc3" /><circle cx="99" cy="46" r="15" fill="#5bdcc3" /><path d="M10 50 Q21 60 32 50 M88 50 Q99 60 110 50" fill="none" stroke="#17937f" stroke-width="3" />
  <path d="M38 18 L34 -4 L52 8 Z M82 18 L86 -4 L68 8 Z" fill="#23b39b" /><path d="M40 13 L38 3 L47 9 Z M80 13 L82 3 L73 9 Z" fill="#b6f36a" />
  <rect x="34" y="6" width="52" height="33" rx="14" fill="#5bdcc3" /><path d="M36 24 Q60 32 84 24 V26 Q82 39 72 39 H48 Q38 39 36 26 Z" fill="#23b39b" /><rect x="39" y="14" width="42" height="15" rx="7.5" fill="#1f1b3a" /><path d="M46 23 q4.5 -6 9 0 M65 23 q4.5 -6 9 0" fill="none" stroke="#b6f36a" stroke-width="3" stroke-linecap="round" />
{:else if kind === 'kitsune'}
  <path d="M84 100 C120 104 122 62 100 50 C108 70 96 78 82 82 Z" fill="#fff" /><path d="M100 50 C116 58 116 76 108 84 C110 68 106 58 100 50" fill="#f04f78" /><path d="M78 104 C108 114 116 88 104 76 C102 90 90 92 78 90 Z" fill="#ffe9ef" />
  <path d="M40 82 Q34 112 44 114 H82 Q92 104 80 82 Z" fill="#fff" /><path d="M48 104 V114 M64 104 V114" stroke="#e3c9d3" stroke-width="2" />
  <path d="M26 58 L22 20 L48 38 M86 58 L92 20 L66 38" fill="#fff" /><path d="M30 46 L28 30 L41 40 M82 46 L86 30 L73 40" fill="#f04f78" />
  <path d="M57 34 C78 34 92 46 92 60 C88 78 70 90 57 92 C44 90 26 78 22 60 C22 46 36 34 57 34" fill="#fff" />
  <path d="M32 60 Q40 52 47 61 M67 61 Q74 52 82 60" fill="none" stroke={INK} stroke-width="3" stroke-linecap="round" /><path d="M30 68 l9 2 M84 68 l-9 2" stroke="#f04f78" stroke-width="2.6" stroke-linecap="round" /><path d="M57 40 l3.5 6 l-3.5 6 l-3.5 -6 z" fill="#f04f78" />
  <ellipse cx="57" cy="74" rx="4" ry="3" fill={INK} /><path d="M50 79 Q54 83 57 79 Q60 83 64 79" fill="none" stroke={INK} stroke-width="2" stroke-linecap="round" />
  <path d="M40 90 Q58 100 76 90 L76 96 Q58 106 40 96 Z" fill="#c4283c" /><circle cx="58" cy="102" r="5" fill="#ffd24d" />
{:else}
  <path d="M28 60 Q22 108 60 112 Q98 108 92 60 Z" fill="#7a5fd0" /><path d="M60 62 Q36 66 40 98 Q60 110 80 98 Q84 66 60 62" fill="#d9d0ff" /><path d="M50 80 l5 4 l5 -4 l5 4 l5 -4 M48 90 l6 4 l6 -4 l6 4 l6 -4" fill="none" stroke="#a78fe8" stroke-width="2.4" />
  <path d="M26 58 Q8 80 26 100 Q36 84 34 64 Z M94 58 Q112 80 94 100 Q84 84 86 64 Z" fill="#5a41ad" />
  <path d="M24 20 L42 28 Q60 20 78 28 L96 20 Q100 66 60 70 Q20 66 24 20" fill="#7a5fd0" />
  <circle cx="45" cy="45" r="14" fill="#fff" /><circle cx="75" cy="45" r="14" fill="#fff" /><circle cx="46" cy="46" r="8.5" fill="#e0a100" /><circle cx="74" cy="46" r="8.5" fill="#e0a100" /><circle cx="46" cy="46" r="5" fill={INK} /><circle cx="74" cy="46" r="5" fill={INK} /><circle cx="43.5" cy="43" r="2.5" fill="#fff" /><circle cx="71.5" cy="43" r="2.5" fill="#fff" />
  <path d="M55 54 H65 L60 64 Z" fill="#ffb03a" /><path d="M46 112 v5 M52 112 v5 M68 112 v5 M74 112 v5" stroke="#ffb03a" stroke-width="3" stroke-linecap="round" />
{/if}
