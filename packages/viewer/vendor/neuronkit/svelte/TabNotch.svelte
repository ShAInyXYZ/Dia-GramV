<script>
  // joined: a bordered host whose straight edge must disappear beneath the notch.
  let { variant = "default" } = $props();
  const shoulder = 'M 0 31.5 C 18 31.5 14 0.5 38 0.5 L 82 0.5 C 106 0.5 102 31.5 120 31.5';
</script>
<!-- The joined face bleeds outward only; no mask stroke extends into the host. -->
<svg class="nk-tab-shoulder" data-notch-variant={variant === "joined" ? "joined" : undefined} viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
  {#if variant === "joined"}
    <path class="nk-tab-shoulder-face" d={`${shoulder} V 36 H 0 Z`}/>
    <path class="nk-tab-shoulder-outline" d={shoulder}/>
  {:else}
    <path d={shoulder}/>
  {/if}
</svg>
