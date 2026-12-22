<svelte:options namespace="svg" />

<script lang="ts">
  // Backgrounds of the themes for teenagers, in the same 375 × 812 picture as Scene.
  import Hunter from './Hunter.svelte'
  import type { Mood } from './Friend.svelte'
  import type { HunterTheme } from '../../../lib/theme.svelte'

  let { theme, mood }: { theme: HunterTheme; mood: Mood } = $props()
  const id = $props.id()

  const SKY: Record<HunterTheme, [string, string, string]> = {
    portal: ['#050a18', '#0c1c3a', '#123a5e'],
    eclipse: ['#12060c', '#3d0f1c', '#8c2a1c'],
    storm: ['#070d10', '#14282b', '#2f4f49'],
  }
  const GLOW: Record<HunterTheme, string> = { portal: '#37d5ff', eclipse: '#ff7a3d', storm: '#ffe27a' }
  /** Embers and sparks near the edges and around the character. */
  const SPARKS = [[18, 90], [356, 140], [10, 260], [366, 330], [14, 450], [360, 500], [40, 610], [330, 600], [24, 700], [346, 690], [180, 24], [300, 40]]
</script>

<defs>
  <linearGradient id="{id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={SKY[theme][0]} /><stop offset="0.6" stop-color={SKY[theme][1]} /><stop offset="1" stop-color={SKY[theme][2]} /></linearGradient>
  <radialGradient id="{id}-glow"><stop offset="0" stop-color={GLOW[theme]} stop-opacity="0.75" /><stop offset="1" stop-color={GLOW[theme]} stop-opacity="0" /></radialGradient>
</defs>
<rect width="375" height="812" fill="url(#{id}-sky)" />

{#if theme === 'portal'}
  <circle cx="188" cy="660" r="190" fill="url(#{id}-glow)" />
  <path d="M188 536 C246 536 276 596 276 668 C276 734 246 780 188 780 C130 780 100 734 100 668 C100 596 130 536 188 536" fill="#0d5f92" />
  <path d="M188 552 C236 552 260 606 260 668 C260 726 236 766 188 766 C140 766 116 726 116 668 C116 606 140 552 188 552" fill="#1c9ad0" />
  <path d="M188 574 C224 574 242 618 242 668 C242 712 224 746 188 746 C152 746 134 712 134 668 C134 618 152 574 188 574" fill="#7ce7ff" />
  <path d="M120 640 Q170 560 236 604 M256 690 Q220 772 144 730 M132 700 Q124 620 184 584 M244 640 Q256 710 196 756" fill="none" stroke="#dffaff" stroke-width="3" stroke-linecap="round" opacity="0.8" />
  <path d="M0 520 L42 560 L30 610 L70 660 L56 730 L84 812 H0 Z M375 500 L330 556 L346 612 L304 664 L322 734 L292 812 H375 Z" fill="#060c1a" /><path d="M42 560 L30 610 L70 660 L56 730 M330 556 L346 612 L304 664 L322 734" fill="none" stroke="#1f6f9c" stroke-width="2.5" />
  <path d="M0 780 L90 764 L188 774 L290 762 L375 782 V812 H0 Z" fill="#081022" /><path d="M0 780 L90 764 L188 774 L290 762 L375 782" fill="none" stroke="#37d5ff" stroke-width="2" />
  <g data-who transform="translate(127 561) scale(0.97)"><Hunter who="portal" {mood} /></g>
{:else if theme === 'eclipse'}
  <circle cx="150" cy="612" r="170" fill="url(#{id}-glow)" />
  <circle cx="150" cy="612" r="84" fill="#ffb066" /><circle cx="150" cy="612" r="78" fill="#1a070d" />
  <path d="M150 512 l5 20 l-10 0 z M150 712 l5 -20 l-10 0 z M50 612 l20 5 v-10 z M250 612 l-20 5 v-10 z M80 542 l18 11 l-7 7 z M220 542 l-18 11 l7 7 z M80 682 l18 -11 l-7 -7 z" fill="#ffb066" />
  <path d="M0 720 L40 690 L70 712 L120 676 L176 716 L240 684 L300 718 L375 680 V812 H0 Z" fill="#2a0c16" />
  <path d="M10 640 H46 V780 H10 Z M4 628 H52 V642 H4 Z M66 700 L92 690 V780 H66 Z M322 610 H362 V780 H322 Z M316 598 L368 596 V612 H316 Z" fill="#190710" /><path d="M46 642 V780 M92 690 V780 M322 612 V780" stroke="#a8301f" stroke-width="2.5" /><path d="M20 652 V780 M32 652 V780 M336 622 V780 M348 622 V780" stroke="#2f0f1a" stroke-width="3" />
  <path d="M0 778 L110 762 L230 776 L375 764 V812 H0 Z" fill="#10050a" /><path d="M0 778 L110 762 L230 776 L375 764" fill="none" stroke="#ff7a3d" stroke-width="2" />
  <g data-who transform="translate(172 561) scale(0.97)"><Hunter who="eclipse" {mood} /></g>
{:else}
  <path d="M-10 500 Q50 470 110 492 Q170 460 230 488 Q300 458 385 494 V560 Q300 530 230 556 Q150 530 90 560 Q40 540 -10 566 Z" fill="#0d181b" /><path d="M-10 540 Q60 520 130 546 Q220 516 385 552 V590 Q280 560 180 588 Q80 566 -10 596 Z" fill="#1b3034" />
  <circle cx="120" cy="590" r="130" fill="url(#{id}-glow)" opacity="0.6" />
  <path d="M96 520 L70 590 L92 588 L58 664 L118 578 L96 580 L122 520 Z" fill="#ffe27a" /><path d="M330 508 L314 552 L328 552 L304 606 M92 588 L128 640 L120 642 L142 690" fill="none" stroke="#ffe27a" stroke-width="3" stroke-linejoin="round" />
  <!-- A dragon behind the roof: open wings, long neck, head turned to the hunter. -->
  <g stroke="#3fae86" stroke-width="2" stroke-linejoin="round">
    <path d="M84 764 L34 612 L-24 566 L-12 650 Q12 648 16 680 Q38 678 46 710 Q66 712 84 764 Z M112 764 L170 604 L232 560 L220 648 Q198 648 192 680 Q170 680 162 712 Q142 714 112 764 Z" fill="#0f2b26" />
    <path d="M34 612 L16 680 M34 612 L46 710 M170 604 L192 680 M170 604 L162 712" fill="none" />
    <path d="M52 812 Q58 744 92 716 Q110 698 96 672 L88 648 L62 640 L88 632 L74 610 L102 622 Q120 620 134 632 L168 648 L172 658 L150 662 L164 670 L136 676 L126 682 Q144 712 128 742 Q118 772 134 812 Z" fill="#081a17" />
  </g>
  <path d="M112 640 L130 645 Q124 653 114 649 Z" fill="#ffd24d" /><path d="M122 642 v8" stroke="#081a17" stroke-width="2.4" /><path d="M160 652 l4 2" stroke="#ffd24d" stroke-width="2" stroke-linecap="round" /><path d="M116 700 l8 4 M112 716 l10 4 M102 732 l12 5 M94 750 l14 5 M88 770 l18 5" stroke="#3fae86" stroke-width="2.4" stroke-linecap="round" />
  <path d="M0 640 H26 V780 H0 Z M336 620 H375 V780 H336 Z M300 668 H336 V780 H300 Z" fill="#0a1214" /><g fill="#ffd24d" opacity="0.8"><rect x="344" y="636" width="7" height="9" /><rect x="360" y="654" width="7" height="9" /><rect x="310" y="684" width="7" height="9" /><rect x="8" y="660" width="7" height="9" /><rect x="346" y="690" width="7" height="9" /></g>
  <path d="M0 772 H375 V812 H0 Z" fill="#0c1518" /><path d="M0 772 H375" stroke="#ffd24d" stroke-width="2" /><path d="M0 786 H375" stroke="#1f3236" stroke-width="4" />
  <g data-who transform="translate(204 557) scale(0.97)"><Hunter who="storm" {mood} /></g>
{/if}

{#each SPARKS as [x, y], i (i)}<path d="M{x} {y - 5} l2.5 5 l-2.5 5 l-2.5 -5 z" fill={GLOW[theme]} opacity={i % 2 ? 0.9 : 0.5} />{/each}
