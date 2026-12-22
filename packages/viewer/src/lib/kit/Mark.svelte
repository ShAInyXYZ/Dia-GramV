<script lang="ts">
  // The Dia-GramV mark: a D with the diagram cut out of it as a V — two cards
  // routed, bevel and all, into one port. Inline so it takes the accent from
  // its context; assets/mark.svg is the same drawing in Mint for everywhere else.
  let { size = 20 }: { size?: number } = $props();
</script>

<svg class="mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <defs>
    <mask id="dgv-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
      <rect width="24" height="24" fill="#fff" />
      <g fill="#000"><rect x="5.8" y="5.5" width="4.4" height="4.4" rx="1.3" /><rect x="13.8" y="5.5" width="4.4" height="4.4" rx="1.3" /><circle cx="12" cy="16.3" r="2.3" /></g>
      <path d="M8 9.9V11.5L12 15.5L16 11.5V9.9" fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
    </mask>
  </defs>
  <path d="M5.8 3.2H12.2C17.3 3.2 21 6.9 21 12C21 17.1 17.3 20.8 12.2 20.8H5.8C4.29 20.8 3.2 19.71 3.2 18.2V5.8C3.2 4.29 4.29 3.2 5.8 3.2Z" mask="url(#dgv-cut)" />
</svg>

<style>
  .mark { display: block; flex: none; fill: var(--accent); }
</style>
