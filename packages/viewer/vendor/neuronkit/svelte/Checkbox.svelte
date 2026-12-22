<script>
  // <Checkbox bind:checked>Watch this peer</Checkbox>
  let { checked = $bindable(false), disabled = false, children, ...rest } = $props();
</script>
<label class="nk-checkbox"><input type="checkbox" bind:checked {disabled} {...rest}> {@render children?.()}</label>
