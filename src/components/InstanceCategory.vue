<template>
  <TooltipWrapper v-if="categoryId || vibeIdList" side="top">
    <template #content>
      <div class="flex flex-col gap-1">
        <span v-if="categoryId">
          {{ t("dialog.user.info.instance_category") }}
          {{ instanceCategory?.name ?? categoryId }}
        </span>
        <span v-if="vibeIdList"> {{ t("dialog.user.info.instance_vibes") }} {{ instanceVibeTitles }} </span>
      </div>
    </template>
    <span class="flex shrink-0 items-center text-muted-foreground">
      <i :class="['text-base leading-none', instanceCategory?.icon ?? 'ri-apps-2-line']" />
    </span>
  </TooltipWrapper>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { instanceCategoryIcons } from "../shared/constants/instance";
import { useInstanceStore } from "../stores/instance";

const props = withDefaults(
  defineProps<{
    location?: string | undefined;
  }>(),
  {
    location: "",
  }
);

const { t } = useI18n();

const instanceStore = useInstanceStore();
const { cachedInstances } = instanceStore;
const { instanceCategories, instanceVibes, lastInstanceApplied } = storeToRefs(instanceStore);

const isInstanceCategoryIconKey = (value: string): value is keyof typeof instanceCategoryIcons => Object.hasOwn(instanceCategoryIcons, value);

const currentInstance = computed(() => {
  const location = props.location;
  return lastInstanceApplied.value === location ? cachedInstances.get(location) : cachedInstances.get(location);
});

const categoryId = computed(() => currentInstance.value?.categoryId ?? "");

const vibeIdList = computed(() => (currentInstance.value?.vibeIds ?? []).join(","));

const instanceCategory = computed(() => {
  if (!categoryId.value) return null;
  const category = instanceCategories.value.find((entry) => entry.id === categoryId.value);
  if (!category) return null;
  const icon = isInstanceCategoryIconKey(category.iconUrl) ? instanceCategoryIcons[category.iconUrl] : undefined;
  return { name: category.name, icon };
});

const instanceVibeTitles = computed(() => {
  if (!vibeIdList.value) return "";
  const vibeById = new Map(instanceVibes.value.map((vibe): [string, string] => [vibe.id, vibe.title]));
  return vibeIdList.value
    .split(",")
    .map((id) => vibeById.get(id) ?? id)
    .join(", ");
});
</script>
