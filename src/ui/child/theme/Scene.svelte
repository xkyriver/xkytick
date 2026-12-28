<script lang="ts">
  // The still picture of a theme, for the stage and the theme list. Nothing moves,
  // so it does not compete with the task.
  import Friend, { type Kind, type Mood } from './Friend.svelte'
  import AnimeScene from './AnimeScene.svelte'
  import HunterScene from './HunterScene.svelte'
  import { isAnime, isHunter, type Theme } from '../../../lib/theme.svelte'

  let { theme, mood = 'hello' }: { theme: Theme; mood?: Mood } = $props()
  const sky = $props.id()
</script>

{#snippet friend(kind: Kind, x: number, y: number, scale: number)}
  <g data-who transform="translate({x} {y}) scale({scale})"><Friend {kind} {mood} /></g>
{/snippet}

{#if theme !== 'plain'}
  <svg class={{ scene: true, night: isHunter(theme) }} viewBox="0 0 375 812" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    {#if isHunter(theme)}
      <HunterScene {theme} {mood} />
    {:else if isAnime(theme)}
      <AnimeScene {theme} {mood} />
    {:else if theme === 'space'}
      <!-- The logo's sky, seen where the stage shows it. -->
      <defs><linearGradient id={sky} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="560" y2="745"><stop stop-color="#1b2a6b" /><stop offset="1" stop-color="#7a3fd0" /></linearGradient></defs>
      <rect width="375" height="812" fill="url(#{sky})" />
      {#each [[20, 30], [70, 90], [130, 24], [210, 60], [250, 18], [16, 170], [360, 210], [12, 330], [364, 370], [8, 480], [366, 520], [40, 640], [110, 610], [200, 650], [270, 615], [345, 640]] as [x, y], i (i)}
        <circle cx={x} cy={y} r={i % 3 === 0 ? 2.6 : 1.6} fill={i % 4 === 0 ? '#ffe28a' : '#fff'} />
      {/each}
      <circle cx="330" cy="62" r="30" fill="#ff9d6c" /><ellipse cx="330" cy="62" rx="50" ry="10" fill="none" stroke="#ffd9a0" stroke-width="5" transform="rotate(-18 330 62)" />
      <path d="M0 742 Q190 690 375 738 V812 H0 z" fill="#d9cff2" /><ellipse cx="70" cy="776" rx="26" ry="8" fill="#b9a9de" /><ellipse cx="215" cy="752" rx="17" ry="5" fill="#b9a9de" /><ellipse cx="310" cy="786" rx="30" ry="9" fill="#b9a9de" />
      {@render friend('rocket', 262, 640, 0.95)}
      {@render friend('alien', 30, 652, 0.85)}
      {@render friend('alien', 150, 692, 0.5)}
    {:else if theme === 'sea'}
      <rect width="375" height="812" fill="#8fdcf2" /><path d="M0 210 Q94 180 188 210 T375 210 V812 H0 z" fill="#63c3e6" /><path d="M0 480 Q94 450 188 480 T375 480 V812 H0 z" fill="#3fa4d3" />
      {#each [[24, 120, 9], [352, 170, 12], [14, 360, 7], [362, 420, 9], [22, 590, 10], [120, 628, 7], [342, 620, 12]] as [x, y, r], i (i)}
        <circle cx={x} cy={y} {r} fill="#fff" opacity="0.45" />
      {/each}
      <path d="M0 756 Q100 728 200 752 T375 744 V812 H0 z" fill="#f6dc9c" />
      <path d="M18 770 Q4 730 20 700 Q34 672 20 644 M344 768 Q362 730 346 700 Q334 676 348 650" fill="none" stroke="#2f9e6e" stroke-width="11" stroke-linecap="round" />
      <path d="M190 776 l6 -13 l6 13 l14 1 l-11 9 l4 13 l-13 -8 l-13 8 l4 -13 l-11 -9 z" fill="#ff7d6b" />
      {@render friend('octopus', 52, 660, 0.95)}
      {@render friend('fish', 226, 640, 0.85)}
      {@render friend('fish', 290, 28, 0.5)}
    {:else if theme === 'forest'}
      <rect width="375" height="812" fill="#cdeef5" /><circle cx="322" cy="62" r="32" fill="#ffd75e" />
      <path d="M30 78 q8 -24 32 -14 q22 -16 34 8 q22 2 16 18 H34 q-18 0 -4 -12" fill="#fff" />
      <path d="M0 560 Q90 500 200 552 T375 530 V812 H0 z" fill="#a9dc93" /><path d="M0 700 Q130 640 375 700 V812 H0 z" fill="#79c267" /><path d="M0 762 Q190 730 375 764 V812 H0 z" fill="#5aa84d" />
      {#each [[8, 600, 1], [330, 590, 1.15], [180, 636, 0.7]] as [x, y, k], i (i)}
        <g transform="translate({x} {y}) scale({k})"><rect x="16" y="66" width="12" height="34" rx="4" fill="#8a5a34" /><path d="M22 0 L48 44 H36 L54 76 H-10 L8 44 H-4 z" fill="#2f8f5b" /></g>
      {/each}
      {@render friend('fox', 60, 672, 0.95)}
      {@render friend('hedgehog', 232, 684, 0.8)}
      <path d="M196 780 v-14" stroke="#fff6e0" stroke-width="9" stroke-linecap="round" /><path d="M178 766 Q196 738 214 766 z" fill="#e2503f" /><circle cx="191" cy="758" r="3" fill="#fff" /><circle cx="202" cy="761" r="2.4" fill="#fff" />
    {:else}
      <rect width="375" height="812" fill="#ffe3b3" /><rect y="430" width="375" height="382" fill="#ffd08f" /><circle cx="60" cy="70" r="34" fill="#ff9d57" />
      <path d="M232 700 L296 500 Q312 492 328 500 L392 700 z" fill="#a8694d" /><path d="M289 522 L296 500 Q312 492 328 500 L336 526 Q324 514 316 532 Q306 512 289 522" fill="#ff6b4a" />
      <circle cx="318" cy="470" r="15" fill="#fff" opacity="0.8" /><circle cx="336" cy="448" r="20" fill="#fff" opacity="0.7" />
      <path d="M0 706 Q140 650 375 708 V812 H0 z" fill="#a5cf6b" /><path d="M0 764 Q190 734 375 768 V812 H0 z" fill="#7fb04c" />
      <path d="M22 740 Q30 680 24 632" fill="none" stroke="#9a6538" stroke-width="11" stroke-linecap="round" /><path d="M24 632 Q-2 608 -20 640 M24 632 Q4 596 -10 600 M24 632 Q50 598 66 612 M24 632 Q58 622 70 650" fill="none" stroke="#3f9a55" stroke-width="11" stroke-linecap="round" />
      {@render friend('dino', 84, 664, 0.98)}
      {@render friend('babydino', 246, 690, 0.72)}
    {/if}
  </svg>
{/if}

<style>
  .scene {
    display: block;
    width: 100%;
    height: 100%;
  }
  @media (prefers-color-scheme: dark) {
    .scene:not(.night) {
      filter: brightness(0.5);
    }
  }
</style>
