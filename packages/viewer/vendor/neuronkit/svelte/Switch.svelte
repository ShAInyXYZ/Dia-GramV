<script>
  // <Switch bind:checked label="Autostart" />
  import { nk } from "./nk.js";
  let { checked = $bindable(false), label, disabled = false, onchange, ...rest } = $props();
</script>
<button class="nk-switch" type="button" role="switch" aria-checked={checked} aria-label={label} {disabled} {...rest}
  use:nk={{ onchange: (v) => { checked = v; onchange?.(v); } }}><span class="nk-switch-thumb"></span></button>
