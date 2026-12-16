<template>
  <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--card-min)),1fr))] items-center gap-x-3 gap-y-2" :style="{ '--card-min': cardMin + 'px' }">
    <ButtonGroup class="@container/actions w-full [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1.5">
      <Button type="button" variant="outline" size="sm" :disabled="isRefreshing" :aria-busy="isRefreshing" @click="emit('refresh')">
        <Spinner v-if="isRefreshing" aria-hidden="true" class="@max-[10.75rem]/actions:hidden" />
        <RefreshCw v-else class="@max-[10.75rem]/actions:hidden" />
        <span class="truncate" :title="t('dialog.gallery_icons.refresh')">{{ t("dialog.gallery_icons.refresh") }}</span>
      </Button>
      <Button type="button" variant="outline" size="sm" :disabled="!userStore.isLocalUserVrcPlusSupporter || isUploading" @click="emit('upload')">
        <Upload class="@max-[10.75rem]/actions:hidden" />
        <span class="truncate" :title="t('dialog.gallery_icons.upload')">{{ t("dialog.gallery_icons.upload") }}</span>
      </Button>
    </ButtonGroup>
    <slot name="controls" />
    <ItemGroup class="col-span-full mt-1 grid grid-cols-subgrid gap-3">
      <slot>
        <div class="col-span-full flex min-h-28 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
          <Spinner v-if="isRefreshing || isUploading" />
          <span v-else-if="!userStore.isLocalUserVrcPlusSupporter">{{ t("common.no_data") }}</span>
          <span v-else>{{ t("dialog.gallery_icons.drop_images") }}</span>
        </div>
      </slot>
    </ItemGroup>
  </div>
</template>

<script setup lang="ts">
import { RefreshCw, Upload } from "lucide-vue-next";
import { useI18n } from "vue-i18n";
import Button from "@/components/ui/button/Button.vue";
import ButtonGroup from "@/components/ui/button-group/ButtonGroup.vue";
import ItemGroup from "@/components/ui/item/ItemGroup.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { useUserStore } from "@/stores/user";

withDefaults(defineProps<{ cardMin?: number; isRefreshing: boolean; isUploading: boolean }>(), { cardMin: 160 });
const emit = defineEmits<{ refresh: []; upload: [] }>();
const userStore = useUserStore();
const { t } = useI18n();
</script>
