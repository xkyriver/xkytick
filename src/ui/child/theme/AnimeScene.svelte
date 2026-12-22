<svelte:options namespace="svg" />

<script lang="ts">
  // Backgrounds of the anime themes, in the same 375 × 812 picture as Scene.
  import Anime, { type AnimeKind } from './Anime.svelte'
  import type { AnimeTheme } from '../../../lib/theme.svelte'

  let { theme }: { theme: AnimeTheme } = $props()
  const id = $props.id()

  const SKY: Record<AnimeTheme, [string, string, string]> = {
    ninja: ['#141338', '#3a2a6b', '#b8456f'],
    sakura: ['#8fc7f2', '#ffd9e6', '#ffb7cf'],
    mecha: ['#0d1b3d', '#24508c', '#ff8a5c'],
    magic: ['#2a1a6b', '#7a48c2', '#ff9ec7'],
  }
</script>

{#snippet cast(kind: AnimeKind, x: number, y: number, scale: number)}
  <g transform="translate({x} {y}) scale({scale})"><Anime {kind} /></g>
{/snippet}
{#snippet petal(x: number, y: number, r: number, turn: number)}
  <path d="M0 0 C{r} {-r} {r * 2} {-r * 0.4} {r * 2} {r * 0.4} C{r * 1.6} {r} {r * 0.6} {r} 0 0" fill="#ff9dbd" transform="translate({x} {y}) rotate({turn})" />
{/snippet}

<defs>
  <linearGradient id="{id}-sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color={SKY[theme][0]} /><stop offset="0.6" stop-color={SKY[theme][1]} /><stop offset="1" stop-color={SKY[theme][2]} />
  </linearGradient>
</defs>
<rect width="375" height="812" fill="url(#{id}-sky)" />

{#if theme === 'ninja'}
  {#each [[24, 40], [90, 18], [150, 70], [210, 26], [16, 210], [362, 260], [10, 420], [366, 470], [60, 560], [180, 585]] as [x, y], i (i)}<circle cx={x} cy={y} r={i % 3 ? 1.5 : 2.4} fill="#fff" />{/each}
  <circle cx="278" cy="612" r="78" fill="#ffe9b8" /><circle cx="256" cy="592" r="11" fill="#f5d48f" /><circle cx="304" cy="628" r="16" fill="#f5d48f" /><circle cx="300" cy="582" r="7" fill="#f5d48f" />
  <path d="M0 690 L52 640 L96 682 L140 652 L190 700 H375 V812 H0 Z" fill="#2c1f55" />
  <path d="M8 706 Q60 696 76 668 Q92 696 144 706 L136 716 H16 Z M30 716 H122 V760 H30 Z" fill="#1c1640" /><path d="M42 726 h16 v18 h-16 z M68 726 h16 v18 h-16 z M94 726 h16 v18 h-16 z" fill="#ffbe55" />
  <path d="M-10 764 Q120 752 190 742 Q270 752 390 760 V812 H-10 Z" fill="#110d2b" /><path d="M-10 764 Q120 752 190 742 Q270 752 390 760" fill="none" stroke="#4a3a86" stroke-width="5" /><path d="M20 768 V812 M70 763 V812 M120 758 V812 M170 751 V812 M220 751 V812 M270 757 V812 M320 762 V812" stroke="#2a2154" stroke-width="4" />
  {@render cast('ninja', 196, 608, 1.24)}
{:else if theme === 'sakura'}
  <circle cx="64" cy="70" r="36" fill="#fff6e0" />
  <path d="M96 690 L196 548 Q210 540 224 548 L330 690 Z" fill="#7d8fc9" /><path d="M165 592 L196 548 Q210 540 224 548 L257 592 L240 584 L226 600 L210 584 L194 600 L182 584 Z" fill="#fff" />
  <path d="M0 700 Q90 660 200 690 T375 676 V812 H0 Z" fill="#9cc98a" /><path d="M0 762 Q180 728 375 762 V812 H0 Z" fill="#76b06b" />
  <path d="M34 640 H50 V764 H34 Z M118 640 H134 V764 H118 Z M26 664 H142 V676 H26 Z" fill="#d8343f" /><path d="M12 624 Q84 640 156 624 L152 644 Q84 654 16 644 Z" fill="#b3202e" /><path d="M76 648 h16 v18 h-16 z" fill="#ffd24d" />
  <path d="M388 800 Q350 720 362 640 Q340 610 300 600 M362 640 Q372 600 390 590" fill="none" stroke="#6b4030" stroke-width="13" stroke-linecap="round" />
  <g fill="#ffa9c6"><circle cx="300" cy="592" r="27" /><circle cx="336" cy="572" r="34" /><circle cx="372" cy="590" r="34" /></g><g fill="#ffc9db"><circle cx="292" cy="584" r="14" /><circle cx="328" cy="560" r="18" /><circle cx="364" cy="574" r="17" /></g>
  {#each [[20, 150, 6, 20], [350, 200, 7, 80], [12, 330, 5, 140], [358, 380, 6, 40], [18, 520, 7, 100], [220, 620, 5, 30], [170, 720, 6, 160], [262, 640, 5, 70], [330, 30, 6, 10], [180, 16, 5, 50]] as [x, y, r, a], i (i)}{@render petal(x, y, r, a)}{/each}
  {@render cast('sakura', 176, 636, 1.18)}
  {@render cast('kitsune', 62, 704, 0.62)}
{:else if theme === 'mecha'}
  {#each [[30, 50], [120, 24], [200, 80], [340, 40], [14, 240], [364, 300], [10, 430]] as [x, y], i (i)}<circle cx={x} cy={y} r="1.8" fill="#bfe9ff" />{/each}
  <path d="M0 640 H34 V600 H62 V654 H92 V570 H100 V548 H106 V570 H128 V660 H168 V622 H206 V664 H246 V590 H288 V640 H320 V612 H375 V812 H0 Z" fill="#1a3a6e" />
  <path d="M0 704 H46 V668 H88 V716 H140 V682 H190 V720 H262 V690 H310 V716 H375 V812 H0 Z" fill="#10264d" />
  <g fill="#ffd98a">{#each [[10, 616], [44, 612], [70, 670], [104, 586], [114, 604], [104, 622], [180, 634], [192, 650], [258, 606], [270, 624], [336, 630], [354, 650], [12, 720], [56, 684], [70, 700], [152, 698], [170, 712], [276, 704], [294, 720], [350, 730]] as [x, y], i (i)}<rect {x} {y} width="6" height="8" />{/each}</g>
  <path d="M46 668 H88 V674 H46 Z M246 590 H288 V595 H246 Z" fill="#35d6de" />
  <path d="M0 770 H375 V812 H0 Z" fill="#0a1833" /><path d="M0 770 H375" stroke="#35d6de" stroke-width="3" /><path d="M20 794 h50 M110 794 h50 M200 794 h50 M290 794 h50" stroke="#ffd24d" stroke-width="4" />
  {@render cast('mecha', 186, 584, 1.62)}
  {@render cast('pilot', 48, 664, 0.98)}
{:else}
  {#each [[26, 36], [96, 14], [170, 58], [236, 20], [350, 90], [14, 190], [364, 250], [12, 360], [360, 420], [16, 540], [120, 590], [220, 560], [340, 575]] as [x, y], i (i)}
    <path d="M{x} {y - 5} l1.5 3.5 l3.5 1.5 l-3.5 1.5 l-1.5 3.5 l-1.5 -3.5 l-3.5 -1.5 l3.5 -1.5 z" fill={i % 3 ? '#fff' : '#ffe28a'} />
  {/each}
  <path d="M318 34 A34 34 0 1 0 344 88 A28 28 0 1 1 318 34" fill="#ffe9a8" />
  <path d="M18 634 Q70 620 122 634 Q112 676 72 700 Q32 676 18 634" fill="#5a3f8f" /><ellipse cx="70" cy="634" rx="54" ry="13" fill="#77c9a0" />
  <path d="M46 632 V590 H60 V600 H78 V576 H94 V632 Z" fill="#e6dcff" /><path d="M42 590 L53 566 L64 590 Z M74 576 L86 546 L98 576 Z" fill="#f0609a" /><path d="M50 606 h6 v10 h-6 z M83 592 h6 v12 h-6 z M64 614 h9 v18 h-9 z" fill="#5a3f8f" />
  <g fill="#ffe3f0"><circle cx="20" cy="770" r="38" /><circle cx="76" cy="784" r="42" /><circle cx="140" cy="776" r="34" /><circle cx="200" cy="786" r="42" /><circle cx="264" cy="778" r="38" /><circle cx="322" cy="784" r="42" /><circle cx="372" cy="766" r="36" /></g><path d="M0 786 H375 V812 H0 Z" fill="#ffe3f0" />
  <g fill="#ffc6de"><circle cx="50" cy="814" r="34" /><circle cx="120" cy="818" r="34" /><circle cx="240" cy="820" r="38" /><circle cx="340" cy="818" r="36" /></g>
  {@render cast('mage', 184, 616, 1.24)}
  {@render cast('owl', 92, 690, 0.56)}
{/if}
