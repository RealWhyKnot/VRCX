<template>
  <div v-if="people.faces.length > 0" class="flex min-w-0 items-center gap-2 border-t border-muted-foreground/20 pt-1.5" data-testid="instance-people-strip">
    <TooltipWrapper side="top" :content="t('view.tools.instance_browser.face_look_up')">
      <span class="shrink-0 text-xs text-muted-foreground" data-testid="instance-people-label">
        {{ t("dialog.previous_instances.spotted") }}
      </span>
    </TooltipWrapper>
    <InstanceFaces
      class="min-w-0 flex-1"
      :faces="people.faces"
      :hidden-count="people.hiddenCount"
      :owners="owners"
      data-testid="instance-people"
      @pick="pickFace"
      @peek="peekFace"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import InstanceFaces from "./InstanceFaces.vue";
import { useInstanceFaces } from "../composables/use-instance-faces";
import { instanceFaceSource, type InstanceFace, type InstancePeopleSource } from "../shared/utils/instance-faces";
import { logError } from "../stores/vrcx-messages";

defineOptions({ name: "InstancePeople" });

const props = defineProps<{ location: string; instance?: InstancePeopleSource | null }>();

const { t } = useI18n();
const sources = computed(() => [instanceFaceSource(props.location, props.instance)]);
const { strangersFor, identify, peek, owners } = useInstanceFaces(sources);
const people = computed(() => strangersFor(props.location));

function pickFace(face: InstanceFace) {
  void identify(face).catch(logError);
}

function peekFace(face: InstanceFace) {
  void peek(face).catch(logError);
}
</script>
