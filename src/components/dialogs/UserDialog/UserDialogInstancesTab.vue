<template>
  <DataTableLayout
    class="min-w-0"
    :table="table.table"
    :loading="isLoading"
    :total-items="shown.length"
    :enable-column-reorder="false"
    :enable-column-visibility="false"
    data-testid="user-instances"
  >
    <template #toolbar>
      <div class="flex min-w-0 items-center justify-between gap-2">
        <div class="flex min-w-0 items-center">
          <Button
            class="rounded-full"
            variant="ghost"
            size="icon-sm"
            :aria-label="t('dialog.user.where_seen.refresh')"
            :disabled="isLoading"
            data-testid="instances-refresh"
            @click="reload"
          >
            <Spinner v-if="isLoading" />
            <RefreshCw v-else />
          </Button>
          <span class="ml-1.5 truncate text-sm tabular-nums" data-testid="instances-count">{{
            t("dialog.user.worlds.total_count", { count: shown.length })
          }}</span>
        </div>
        <div class="flex min-w-0 items-center gap-2">
          <Select :model-value="filter.kind || ALL" @update:model-value="selectKind">
            <SelectTrigger size="sm" class="w-32" data-testid="instances-kind-select"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem :value="ALL">{{ t("dialog.user.where_seen.all") }}</SelectItem>
                <SelectItem v-for="kind in WHERE_SEEN_KINDS" :key="kind" :value="kind">{{ t(`dialog.user.where_seen.${kind}`) }}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <InputGroupField
            v-model="filter.text"
            :maxlength="MAX_FILTER_LENGTH"
            :placeholder="t('dialog.user.where_seen.search_placeholder')"
            size="sm"
            clearable
            class="w-40 min-w-0"
            data-testid="instances-search"
          />
        </div>
      </div>
    </template>
  </DataTableLayout>
</template>

<script setup lang="ts">
import { RefreshCw } from "lucide-vue-next";
import { watch } from "vue";
import { useI18n } from "vue-i18n";

import Button from "@/components/ui/button/Button.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { showUserDialog } from "@/coordinators/user-coordinator";
import { showWorldDialog } from "@/coordinators/world-coordinator";
import { useVrcxVueTable } from "@/lib/table/use-vrcx-vue-table";
import { MAX_FILTER_LENGTH } from "@/shared/utils/instance-sightings";
import { WHERE_SEEN_KINDS, asWhereSeenKind } from "@/shared/utils/where-seen";
import { useInstanceStore } from "@/stores/instance";
import { logError } from "@/stores/notification/errors";
import { useWhereSeen } from "./composables/use-where-seen";
import { createInstanceColumns } from "./user-instances-columns.tsx";

defineOptions({ name: "UserDialogInstancesTab" });

const ALL = "all";
const PAGE_SIZE = 25;

const props = defineProps<{ userId: string; isActive: boolean }>();

const { t } = useI18n();
const instanceStore = useInstanceStore();

const { isLoading, filter, shown, load } = useWhereSeen({ userId: () => props.userId, isActive: () => props.isActive }, logError);

const table = useVrcxVueTable({
  persistKey: "userDialogInstances",
  get data() {
    return shown.value;
  },
  columns: createInstanceColumns({
    onOpenWorld: showWorldDialog,
    onOpenUser: showUserDialog,
    onOpenGroup: showGroupDialog,
    onOpenInfo: (location) => instanceStore.showPreviousInstancesInfoDialog(location),
  }),
  getRowId: (entry) => `${entry.kind}:${entry.location}`,
  initialSorting: [{ id: "lastAt", desc: true }],
  initialPagination: { pageIndex: 0, pageSize: PAGE_SIZE },
  tableOptions: { autoResetPageIndex: false },
});

watch(
  filter,
  () => {
    table.pagination.value = { ...table.pagination.value, pageIndex: 0 };
  },
  { deep: true }
);

function reload() {
  void load().catch(logError);
}

function selectKind(value: unknown) {
  filter.value.kind = asWhereSeenKind(value) ?? "";
}
</script>
