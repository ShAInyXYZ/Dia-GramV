<script>
  // <Button variant="primary" onclick={…}>Save</Button> · href makes it a link.
  // tone="ok" and icon="check" make it a dynamic button (tint + icon on hover).
  import { nk } from "./nk.js";
  let { variant = "", href, type = "button", tone, icon, motion, children, ...rest } = $props();
  const cls = $derived(`nk-button${variant ? ` is-${variant}` : ""}`);
</script>
{#if href}<a class={cls} {href} data-tone={tone} data-icon={icon} data-motion={motion} {...rest} use:nk>{@render children?.()}</a>
{:else}<button class={cls} {type} data-tone={tone} data-icon={icon} data-motion={motion} {...rest} use:nk>{@render children?.()}</button>{/if}
