<template>
  <Dialog v-model:open="changeLogDialog.visible" class="p-4!">
    <DialogContent class="sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.change_log.header") }}</DialogTitle>
      </DialogHeader>
      <div class="changelog-dialog">
        <h2 v-text="changeLogDialog.buildName"></h2>
        <div ref="markdownContainer" class="changelog-markdown mt-2 h-[62vh] overflow-y-auto" @click="handleLinkClick" />
      </div>
      <DialogFooter>
        <Button variant="ghost" class="mr-2" @click="openExternalLink(links.releases)">
          {{ t("dialog.change_log.github") }}
        </Button>
        <Button @click="closeDialog">
          {{ t("dialog.change_log.close") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import Button from "@/components/ui/button/Button.vue";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { ref, watchEffect } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { links } from "../../../shared/constants/link";
import { openExternalLink } from "../../../shared/utils/app-actions";
import { useVRCXUpdaterStore } from "../../../stores/vrcx-updater";

const markdownParser = new Marked({
  async: false,
  gfm: true,
  breaks: false,
});

const VRCXUpdaterStore = useVRCXUpdaterStore();

const { changeLogDialog } = storeToRefs(VRCXUpdaterStore);

const { t } = useI18n();

const markdownContainer = ref<HTMLDivElement | null>(null);

watchEffect(
  () => {
    const container = markdownContainer.value;
    if (!container) {
      return;
    }
    const markdown = changeLogDialog.value.changeLog;
    if (!markdown) {
      container.replaceChildren();
      return;
    }
    const rawHtml = markdownParser.parse(markdown);
    if (typeof rawHtml !== "string") {
      container.replaceChildren();
      return;
    }
    const fragment = DOMPurify.sanitize(rawHtml, { RETURN_DOM_FRAGMENT: true });
    if (fragment) {
      container.replaceChildren(fragment);
    } else {
      container.replaceChildren();
    }
  },
  { flush: "post" }
);

function closeDialog() {
  changeLogDialog.value.visible = false;
}

function handleLinkClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) {
    return;
  }
  const link = event.target.closest("a");
  if (link?.href) {
    event.preventDefault();
    event.stopPropagation();

    openExternalLink(link.href);
  }
}
</script>

<style scoped>
.changelog-dialog :deep(img) {
  width: 100%;
}

.changelog-markdown :deep(ul),
.changelog-markdown :deep(ol) {
  padding-left: 1.5rem;
  margin: 0.5rem 0 1rem;
  list-style-position: outside;
}

.changelog-markdown :deep(ul) {
  list-style-type: disc;
}

.changelog-markdown :deep(ol) {
  list-style-type: decimal;
}

.changelog-markdown :deep(li) {
  margin: 0.25rem 0;
}

.changelog-markdown :deep(h1),
.changelog-markdown :deep(h2),
.changelog-markdown :deep(h3),
.changelog-markdown :deep(h4),
.changelog-markdown :deep(h5),
.changelog-markdown :deep(h6) {
  font-weight: 600;
  line-height: 1.25;
  margin: 1.25rem 0 0.5rem;
}

.changelog-markdown :deep(h1) {
  font-size: 1.5rem;
}

.changelog-markdown :deep(h2) {
  font-size: 1.25rem;
}

.changelog-markdown :deep(h3) {
  font-size: 1.125rem;
}

.changelog-markdown :deep(h4) {
  font-size: 1rem;
}

.changelog-markdown :deep(h5) {
  font-size: 0.95rem;
}

.changelog-markdown :deep(h6) {
  font-size: 0.9rem;
}
</style>
