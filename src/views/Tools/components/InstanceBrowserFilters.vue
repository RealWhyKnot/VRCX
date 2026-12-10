<template>
  <Popover>
    <PopoverTrigger as-child>
      <Button variant="outline" size="sm" class="h-8 shrink-0 gap-1.5" data-testid="filter-panel">
        <ListFilter class="size-4" />
        {{ t("view.tools.instance_browser.filters") }}
        <Badge v-if="activeCount" variant="secondary" class="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-xs" data-testid="filter-count">
          {{ activeCount }}
        </Badge>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-80 border-border/80 p-3 shadow-xl" side="bottom" align="end">
      <div class="grid grid-cols-2 gap-2">
        <Select :model-value="filters.region || ANY" @update:model-value="(value) => emit('choose', 'region', value)">
          <SelectTrigger size="sm" class="w-full min-w-0" data-testid="filter-region">
            <SelectValue>
              <span v-if="filters.region" :class="['flags', filters.region, 'shrink-0']" />
              <span class="truncate">{{ filters.region ? regionName(filters.region, t) : t("view.tools.instance_browser.any_region") }}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_region") }}</SelectItem>
              <SelectItem v-for="region in DISCOVER_REGIONS" :key="region" :value="region">
                <span :class="['flags', region]" />
                {{ regionName(region, t) }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select :model-value="filters.platform || ANY" @update:model-value="(value) => emit('choose', 'platform', value)">
          <SelectTrigger size="sm" class="w-full min-w-0" data-testid="filter-platform"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_platform") }}</SelectItem>
              <SelectItem v-for="platform in DISCOVER_PLATFORMS" :key="platform" :value="platform">
                {{ t(`view.tools.instance_browser.platform_${platform}`) }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select v-if="categories.length" :model-value="filters.categoryId || ANY" @update:model-value="(value) => emit('choose', 'categoryId', value)">
          <SelectTrigger size="sm" class="w-full min-w-0" data-testid="filter-category">
            <SelectValue>
              <span class="truncate">{{ categoryName || t("view.tools.instance_browser.any_category") }}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem :value="ANY">{{ t("view.tools.instance_browser.any_category") }}</SelectItem>
              <SelectItem v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <InputGroupField
          :model-value="filters.minOccupants || ''"
          type="number"
          size="sm"
          clearable
          :min="0"
          :max="DISCOVER_MAX_OCCUPANTS"
          class="w-full min-w-0"
          :placeholder="t('view.tools.instance_browser.min_people')"
          data-testid="filter-min-occupants"
          @update:model-value="(value) => emit('minOccupants', value)"
        />
        <Select v-if="vibes.length" multiple :model-value="filters.vibeIds" @update:model-value="(value) => emit('vibes', value)">
          <SelectTrigger size="sm" class="col-span-2 w-full min-w-0 data-[placeholder]:text-foreground" data-testid="filter-vibes">
            <SelectValue>
              <span class="truncate">{{ vibeNames || t("view.tools.instance_browser.any_vibe") }}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem v-for="vibe in vibes" :key="vibe.id" :value="vibe.id" :disabled="isVibeLocked(vibe.id)" :data-testid="`filter-vibe-${vibe.id}`">
                {{ vibe.title }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Toggle
          variant="outline"
          size="sm"
          class="px-2.5"
          :model-value="filters.isGroupHosted"
          data-testid="filter-group-hosted"
          @update:model-value="(value) => emit('groupHosted', value)"
        >
          {{ t("view.tools.instance_browser.group_hosted") }}
        </Toggle>
        <Toggle
          variant="outline"
          size="sm"
          class="px-2.5"
          :model-value="filters.isTrendingOnly"
          data-testid="filter-trending-only"
          @update:model-value="(value) => emit('trendingOnly', value)"
        >
          {{ t("view.tools.instance_browser.trending_only") }}
        </Toggle>
      </div>
      <div class="mt-3 flex justify-end">
        <Button variant="outline" size="sm" :disabled="!activeCount" data-testid="filter-reset" @click="emit('reset')">
          {{ t("common.actions.reset") }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import { ListFilter } from "lucide-vue-next";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Popover from "@/components/ui/popover/Popover.vue";
import PopoverContent from "@/components/ui/popover/PopoverContent.vue";
import PopoverTrigger from "@/components/ui/popover/PopoverTrigger.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Toggle from "@/components/ui/toggle/Toggle.vue";
import { DISCOVER_MAX_OCCUPANTS, DISCOVER_MAX_VIBES, DISCOVER_PLATFORMS, DISCOVER_REGIONS, type DiscoverFilters } from "@/shared/utils/instance-discovery";
import { regionName } from "@/shared/utils/region";

defineOptions({ name: "InstanceBrowserFilters" });

type FilterChoice = "region" | "platform" | "categoryId";

const props = defineProps<{
  filters: DiscoverFilters;
  categories: readonly { id: string; name: string }[];
  vibes: readonly { id: string; title: string }[];
}>();

const emit = defineEmits<{
  choose: [key: FilterChoice, value: unknown];
  vibes: [value: unknown];
  minOccupants: [value: unknown];
  groupHosted: [isOn: boolean];
  trendingOnly: [isOn: boolean];
  reset: [];
}>();

const ANY = "any";

const { t } = useI18n();

const activeCount = computed(
  () =>
    [
      props.filters.region,
      props.filters.platform,
      props.filters.categoryId,
      props.filters.vibeIds.length > 0,
      props.filters.minOccupants > 0,
      props.filters.isGroupHosted,
      props.filters.isTrendingOnly,
    ].filter(Boolean).length
);

const categoryName = computed(() => props.categories.find((category) => category.id === props.filters.categoryId)?.name ?? "");

const vibeNames = computed(() =>
  props.filters.vibeIds
    .map((vibeId) => props.vibes.find((vibe) => vibe.id === vibeId)?.title ?? "")
    .filter((title) => title !== "")
    .join(", ")
);

function isVibeLocked(vibeId: string): boolean {
  return props.filters.vibeIds.length >= DISCOVER_MAX_VIBES && !props.filters.vibeIds.includes(vibeId);
}
</script>
