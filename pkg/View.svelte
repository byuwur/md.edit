<script>
  import { bindView } from "./binding.mjs";

  let { value = $bindable(), defaultValue, options, onChange, onReady, onError, ...attributes } = $props();
  let host;
  let binding;

  export function getInstance() { return binding?.instance; }

  $effect(() => {
    binding = bindView(host, {
      get onReady() { return onReady; },
      get onError() { return onError; },
      onChange(markdown) {
        value = markdown;
        onChange?.(markdown);
      }
    });
    return () => binding.destroy();
  });

  $effect(() => { void binding.update(value, options, defaultValue); });
</script>

<div {...attributes} bind:this={host}></div>
