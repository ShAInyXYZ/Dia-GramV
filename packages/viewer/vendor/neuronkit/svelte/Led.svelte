<script>
  // <Led tone="ok" /> — ok · warn · crit · busy · info · idle. Say the state in words beside it too.
  let { tone = "idle", label } = $props();
</script>
<span class="nk-led" data-tone={tone} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : "true"}></span>
