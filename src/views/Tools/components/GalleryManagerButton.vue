<template>
  <Button
    v-if="isInstalled"
    variant="outline"
    size="sm"
    class="ml-auto max-w-full"
    :aria-label="`${t('common.actions.open')} VRCInventoryManager`"
    :disabled="isOpening"
    @click="openManager"
  >
    <ExternalLink />
    <span class="truncate"
      ><span class="@max-[23rem]:hidden">{{ t("common.actions.open") + " " }}</span
      >VRCInventoryManager</span
    >
  </Button>
</template>

<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { ExternalLink } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";
import Button from "@/components/ui/button/Button.vue";
import { logError } from "../composables/gallery-file-actions";

const { t } = useI18n();
const isInstalled = ref(false);
const isOpening = ref(false);
let check = 0;

async function refreshInstallation() {
  const current = ++check;
  const host = window.AppApi;
  let isAvailable = false;
  if (typeof host.IsInventoryManagerInstalled === "function" && typeof host.OpenInventoryManager === "function") {
    const reply: unknown = await host.IsInventoryManagerInstalled().catch(() => false);
    isAvailable = reply === true;
  }
  if (current === check) {
    isInstalled.value = isAvailable;
  }
}

async function openManager() {
  if (isOpening.value) {
    return;
  }
  isOpening.value = true;
  try {
    if (await window.AppApi.OpenInventoryManager()) {
      return;
    }
  } catch {
    isInstalled.value = false;
  } finally {
    isOpening.value = false;
  }
  toast.error(t("message.gallery.inventory_manager_unavailable"));
  await refreshInstallation();
}

onMounted(refreshInstallation);
useEventListener(window, "focus", () => {
  void refreshInstallation().catch(logError);
});
</script>
