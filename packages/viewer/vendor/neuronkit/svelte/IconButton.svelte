<script>
  // <IconButton label="Settings" icon="settings" /> — or pass your own svg as children.
  // pressed makes it a toggle (aria-pressed). The label is the tooltip too.
  import { icon as spriteIcon } from "../js/neuronkit.js";
  let { label, icon, pressed, tooltip = true, children, ...rest } = $props();
  let el;
  $effect(() => { if (icon && el && !children) el.replaceChildren(spriteIcon(icon)); });
</script>
<button bind:this={el} class="nk-icon-button" type="button" aria-label={label} aria-pressed={pressed} data-tooltip={tooltip ? label : undefined} {...rest}>{@render children?.()}</button>
