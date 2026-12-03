<template>
  <div
    :class="cn('flex min-w-0 items-center gap-2 overflow-hidden text-muted-foreground rounded-full border border-muted-foreground/10 py-0.5 px-2', props.class)"
  >
    <InstanceCategory :location="locationobject?.tag" />
    <RegionFlag v-if="region" :region="region" class="inline-block shrink-0" />
    <span class="min-w-0 flex-1 cursor-pointer truncate text-muted-foreground" :title="`${accessTypeName} ⋅ #${instanceName}`" @click="showLaunchDialog">
      <Unlock v-if="isUnlocked" :class="['inline-block', 'mr-1.25']" />
      <span>{{ accessTypeName }} ⋅ #{{ instanceName }}</span>
    </span>
    <span v-if="groupName" class="min-w-0 shrink cursor-pointer truncate" :title="groupName" @click="openLocationGroupDialog">({{ groupName }})</span>
    <div v-if="closedAt">
      <TooltipWrapper side="top">
        <template #content>
          {{ t("dialog.user.info.instance_closed_at") }}:
          {{ formatDateFilter(closedAt, "long") }}
        </template>
        <AlertTriangle class="text-orange-500 my-auto" />
      </TooltipWrapper>
    </div>
    <Lock v-if="strict" class="text-muted-foreground" />
  </div>
</template>

<script setup lang="ts">
import { AlertTriangle, Lock, Unlock } from "lucide-vue-next";
import { ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useInstanceStore } from "../stores/instance";
import { useLaunchStore } from "../stores/launch";
import { showGroupDialog } from "../coordinators/group-dialog-coordinator";
import { formatDateFilter } from "../coordinators/date-coordinator";
import { getGroupName } from "../shared/utils/group";
import { parseLocation } from "../shared/utils/location-parser";
import { accessTypeLocaleKeyMap } from "../shared/constants/access-type";
import { logFailure } from "../stores/log-failure";
import type { ParsedLocation } from "../types/vrcx";
import { cn } from "@/lib/utils";
import InstanceCategory from "./InstanceCategory.vue";
import RegionFlag from "./RegionFlag.vue";

const { t } = useI18n();
const { cachedInstances } = useInstanceStore();
const { lastInstanceApplied } = storeToRefs(useInstanceStore());

const launchStore = useLaunchStore();

const props = withDefaults(
  defineProps<{
    locationobject: ParsedLocation | undefined;
    currentuserid?: string;
    worlddialogshortname?: string;
    grouphint?: string;
    class?: string;
  }>(),
  {
    currentuserid: "",
    worlddialogshortname: "",
    grouphint: "",
    class: "",
  }
);

const location = ref("");
const instanceName = ref("");
const accessTypeName = ref("");
const region = ref("us");
const shortName = ref("");
const isUnlocked = ref(false);
const strict = ref(false);
const groupName = ref("");
const closedAt = ref("");

function parse() {
  const locObj = props.locationobject;
  if (!locObj) {
    return;
  }
  location.value = locObj.tag;
  accessTypeName.value = translateAccessType(locObj.accessTypeName);
  strict.value = locObj.strict;
  shortName.value = locObj.shortName;

  isUnlocked.value =
    (props.worlddialogshortname && locObj.shortName && props.worlddialogshortname === locObj.shortName) || props.currentuserid === locObj.userId;

  region.value = locObj.region || "us";

  instanceName.value = locObj.instanceName;
  closedAt.value = "";

  const L = parseLocation(locObj.tag);
  if (!L.isRealInstance) {
    return;
  }

  const instanceRef = cachedInstances.get(L.tag);
  if (typeof instanceRef !== "undefined") {
    if (instanceRef.displayName) {
      instanceName.value = instanceRef.displayName;
    }
    if (instanceRef.closedAt) {
      closedAt.value = instanceRef.closedAt;
    }
  }

  if (props.grouphint) {
    groupName.value = props.grouphint;
  } else if (locObj.groupId) {
    groupName.value = locObj.groupId;
    void getGroupName(locObj.groupId)
      .then((name) => {
        if (name && props.locationobject?.tag === locObj.tag) {
          groupName.value = name;
        }
      })
      .catch(logFailure("Loading group name failed:"));
  } else {
    groupName.value = "";
  }
}

function isAccessTypeKey(value: string): value is keyof typeof accessTypeLocaleKeyMap {
  return Object.hasOwn(accessTypeLocaleKeyMap, value);
}

function translateAccessType(accessTypeNameRaw: string) {
  const key = isAccessTypeKey(accessTypeNameRaw) ? accessTypeLocaleKeyMap[accessTypeNameRaw] : undefined;
  if (!key) {
    return accessTypeNameRaw;
  }
  if (accessTypeNameRaw === "groupPublic" || accessTypeNameRaw === "groupPlus") {
    const groupKey = accessTypeLocaleKeyMap.group;
    return t(groupKey) + " " + t(key);
  }
  return t(key);
}

watch(() => props.locationobject, parse, { immediate: true });

watch(
  () => lastInstanceApplied.value,
  (instanceId) => {
    if (instanceId === location.value) {
      parse();
    }
  },
  { immediate: true }
);

function showLaunchDialog() {
  void launchStore.showLaunchDialog(location.value, shortName.value).catch(logFailure("Opening the launch dialog failed:"));
}

function openLocationGroupDialog() {
  if (!location.value) return;
  const L = parseLocation(location.value);
  if (!L.groupId) return;
  showGroupDialog(L.groupId);
}
</script>
