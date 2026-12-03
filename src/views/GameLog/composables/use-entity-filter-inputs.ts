import { onScopeDispose } from "vue";

const FILTER_DEBOUNCE_MS = 300;

export function useEntityFilterInputs(onCommit: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function schedule(text: string) {
    cancel();
    if (!text.trim()) {
      onCommit();
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      onCommit();
    }, FILTER_DEBOUNCE_MS);
  }

  function commitNow() {
    cancel();
    onCommit();
  }

  onScopeDispose(cancel);

  return { schedule, commitNow, cancel };
}
