<template>
  <div>
    <div class="flex items-center gap-2 flex-wrap">
      <ButtonGroup>
        <Button variant="outline" size="sm" :disabled="galleryDialogInventoryLoading" :aria-busy="galleryDialogInventoryLoading" @click="getInventory()">
          <Spinner v-if="galleryDialogInventoryLoading" aria-hidden="true" />
          <RefreshCw v-else />
          {{ t("dialog.gallery_icons.refresh") }}
        </Button>
        <Button variant="outline" size="sm" @click="redeemReward">
          <Gift />
          {{ t("dialog.gallery_icons.redeem") }}
        </Button>
      </ButtonGroup>
      <Select v-model="inventoryTypeFilter">
        <SelectTrigger size="sm" class="w-44" :aria-label="t('dialog.gallery_icons.all_types')">
          <SelectValue :placeholder="t('dialog.gallery_icons.all_types')" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">{{ t("dialog.gallery_icons.all_types") }}</SelectItem>
            <SelectItem v-for="type in inventoryTypeOptions" :key="type" :value="type">
              {{ type }}
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
    <div v-if="!filteredInventoryTable.length" class="flex min-h-28 items-center justify-center text-sm text-muted-foreground">
      <Spinner v-if="galleryDialogInventoryLoading" />
      <span v-else>{{ t("common.no_data") }}</span>
    </div>
    <ItemGroup v-else class="grid gap-3 mt-3 grid-cols-[repeat(auto-fill,minmax(min(180px,100%),1fr))]">
      <Item
        v-for="(item, index) in filteredInventoryTable"
        :key="item.id"
        variant="outline"
        size="sm"
        class="p-0 pb-4 x-hover-card hover:bg-accent hover:shadow-sm"
        as-child
      >
        <div class="overflow-hidden">
          <GalleryCardMedia :src="item.imageUrl" :name="item.name" :index="index">
            <template #preview>
              <img :src="item.imageUrl" alt="" loading="lazy" class="aspect-square w-full rounded-t-md object-cover" />
            </template>
            <ItemContent class="min-w-0 px-2.5 pt-1.5 pb-0">
              <ItemTitle class="truncate text-sm" :title="item.name">
                {{ item.name }}
              </ItemTitle>
              <ItemDescription v-if="item.description" class="text-xs truncate" :title="item.description">
                {{ item.description }}
              </ItemDescription>
              <ItemDescription v-if="creatorOf(item.attribution)" class="text-xs truncate">
                <button
                  v-if="creatorOf(item.attribution)?.userId"
                  type="button"
                  class="cursor-pointer truncate hover:underline focus-visible:outline-none focus-visible:underline"
                  @click.stop="openCreator(item.attribution)"
                >
                  {{ creatorOf(item.attribution)?.label }}
                </button>
                <span v-else>{{ creatorOf(item.attribution)?.label }}</span>
              </ItemDescription>
              <ItemDescription class="text-[11px] truncate font-mono">
                {{ formatDateFilter(item.created_at, "long") }}
              </ItemDescription>
              <ItemDescription v-if="item.last_equipped_at" class="text-[11px] truncate text-muted-foreground">
                {{ t("dialog.gallery_icons.last_equipped") }}: {{ formatDateFilter(item.last_equipped_at, "short") }}
              </ItemDescription>
              <ItemDescription class="text-xs">{{ item.itemTypeLabel || item.itemType }}</ItemDescription>
            </ItemContent>
            <template v-if="item.itemType === 'bundle'" #actions>
              <Button size="sm" :disabled="galleryDialogInventoryLoading || pendingBundles.has(item.id)" @click="consumeInventoryBundle(item.id)">
                {{ t("dialog.gallery_icons.consume_bundle") }}
              </Button>
            </template>
          </GalleryCardMedia>
        </div>
      </Item>
    </ItemGroup>
  </div>
</template>

<script setup lang="ts">
import { Gift, RefreshCw } from "lucide-vue-next";
import { useI18n } from "vue-i18n";
import Button from "@/components/ui/button/Button.vue";
import ButtonGroup from "@/components/ui/button-group/ButtonGroup.vue";
import Item from "@/components/ui/item/Item.vue";
import ItemContent from "@/components/ui/item/ItemContent.vue";
import ItemDescription from "@/components/ui/item/ItemDescription.vue";
import ItemGroup from "@/components/ui/item/ItemGroup.vue";
import ItemTitle from "@/components/ui/item/ItemTitle.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { formatDateFilter } from "../../../coordinators/date-coordinator";
import { showUserDialog } from "../../../coordinators/user-coordinator";
import { useGalleryInventory } from "../composables/use-gallery-inventory";
import GalleryCardMedia from "./GalleryCardMedia.vue";

const { t } = useI18n();

const {
  getInventory,
  galleryDialogInventoryLoading,
  pendingBundles,
  inventoryTypeFilter,
  inventoryTypeOptions,
  filteredInventoryTable,
  consumeInventoryBundle,
  redeemReward,
} = useGalleryInventory();

function creatorOf(attribution: unknown): { userId: string; label: string } | null {
  if (typeof attribution !== "object" || attribution === null || !("creator" in attribution)) {
    return null;
  }
  const creator: unknown = Reflect.get(attribution, "creator");
  if (typeof creator !== "object" || creator === null) {
    return null;
  }
  const rawUserId: unknown = Reflect.get(creator, "userId");
  const rawCustomName: unknown = Reflect.get(creator, "customName");
  const userId = typeof rawUserId === "string" ? rawUserId : "";
  const customName = typeof rawCustomName === "string" ? rawCustomName : "";
  const label = customName || userId;
  return label ? { userId, label } : null;
}

function openCreator(attribution: unknown) {
  const creator = creatorOf(attribution);
  if (creator?.userId) {
    showUserDialog(creator.userId);
  }
}
</script>
