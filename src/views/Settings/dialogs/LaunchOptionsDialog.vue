<template>
  <Dialog :open="isLaunchOptionsDialogVisible" @update:open="(open) => (open ? null : closeDialog())">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{{ t("dialog.launch_options.header") }}</DialogTitle>
      </DialogHeader>
      <div class="text-xs">
        {{ t("dialog.launch_options.description") }} <br />
        {{ t("dialog.launch_options.example") }}
        <div>--fps=144</div>
        <div>--enable-debug-gui</div>
        <div>--enable-sdk-log-levels</div>
        <div>--enable-udon-debug-logging</div>
      </div>

      <InputGroupTextareaField
        v-model="launchOptionsDialog.launchArguments"
        :autosize="{ minRows: 2, maxRows: 5 }"
        :rows="2"
        placeholder="e.g. --fps=144 --enable-sdk-log-levels"
        input-class="resize-none"
      />

      <template v-if="lastLaunchArguments">
        <div class="text-sm">
          {{ t("dialog.launch_options.last_launch_arguments") }}
        </div>
        <div class="text-xs font-mono break-all select-text">{{ lastLaunchArguments }}</div>
      </template>

      <template v-if="!isLinux">
        <div class="text-sm">
          {{ t("dialog.launch_options.path_override") }}
        </div>

        <InputGroupTextareaField
          v-model="launchOptionsDialog.vrcLaunchPathOverride"
          placeholder="C:\Program Files (x86)\Steam\steamapps\common\VRChat"
          :rows="1"
          class="mb-4"
          spellcheck="false"
          data-gramm="false"
          input-class="resize-none min-h-0"
        />
      </template>

      <DialogFooter>
        <div class="flex items-center justify-between w-full">
          <div>
            <Button variant="outline" class="mr-2" @click="openExternalLink('https://docs.vrchat.com/docs/launch-options')">
              {{ t("dialog.launch_options.vrchat_docs") }}
            </Button>
            <Button variant="outline" @click="openExternalLink('https://docs.unity3d.com/Manual/CommandLineArguments.html')">
              {{ t("dialog.launch_options.unity_manual") }}
            </Button>
          </div>
          <Button @click="updateLaunchOptions">
            {{ t("dialog.launch_options.save") }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { isLinuxHost } from "@/shared/constants/platform";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { computed, ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import InputGroupTextareaField from "@/components/ui/input-group/InputGroupTextareaField.vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import { openExternalLink } from "../../../shared/utils/app-actions";
import { logError } from "../../../stores/notification/errors";
import { useLaunchStore } from "../../../stores/launch";

import { configRepository } from "../../../services/config";

const { t } = useI18n();

const launchStore = useLaunchStore();
const { isLaunchOptionsDialogVisible } = storeToRefs(launchStore);

const launchOptionsDialog = ref({
  launchArguments: "",
  vrcLaunchPathOverride: "",
});

const lastLaunchArguments = ref("");

const isLinux = computed(() => isLinuxHost());

watch(
  isLaunchOptionsDialogVisible,
  async (isVisible) => {
    if (isVisible) {
      lastLaunchArguments.value = await window.AppApi.GetVRChatLaunchArguments().catch(() => "");
    }
  },
  { immediate: true }
);

function init() {
  void configRepository
    .getString("launchArguments")
    .then((launchArguments) => (launchOptionsDialog.value.launchArguments = launchArguments ?? ""))
    .catch(logError);

  void configRepository
    .getString("vrcLaunchPathOverride")
    .then((vrcLaunchPathOverride) => {
      if (vrcLaunchPathOverride === null || vrcLaunchPathOverride === "null") {
        launchOptionsDialog.value.vrcLaunchPathOverride = "";
        void configRepository.setString("vrcLaunchPathOverride", "").catch(logError);
      } else {
        launchOptionsDialog.value.vrcLaunchPathOverride = vrcLaunchPathOverride;
      }
    })
    .catch(logError);
}

init();

function updateLaunchOptions() {
  const D = launchOptionsDialog.value;
  D.launchArguments = D.launchArguments.replace(/\s+/g, " ").trim();
  void configRepository.setString("launchArguments", D.launchArguments).catch(logError);
  if (D.vrcLaunchPathOverride && D.vrcLaunchPathOverride.endsWith(".exe") && !D.vrcLaunchPathOverride.endsWith("launch.exe")) {
    toast.error(t("message.launch.invalid_path"));
    return;
  }
  void configRepository.setString("vrcLaunchPathOverride", D.vrcLaunchPathOverride).catch(logError);
  toast.success("Updated launch options");
  closeDialog();
}

function closeDialog() {
  isLaunchOptionsDialogVisible.value = false;
}
</script>
