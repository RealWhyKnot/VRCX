import { ref, watch, type Ref } from "vue";

export function useLazyOpen(isOpen: () => boolean): Ref<boolean> {
  const hasOpened = ref(isOpen());
  if (!hasOpened.value) {
    const stop = watch(
      isOpen,
      (isNowOpen) => {
        if (isNowOpen) {
          hasOpened.value = true;
          stop();
        }
      },
      { flush: "sync" }
    );
  }
  return hasOpened;
}
