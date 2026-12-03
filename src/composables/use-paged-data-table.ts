import { computed } from "vue";
import type { RowData } from "@tanstack/vue-table";

import { useVrcxVueTable } from "../lib/table/use-vrcx-vue-table";
import type { VrcxTableOptions } from "../lib/table/use-vrcx-vue-table";
import { useAppearanceSettingsStore } from "../stores/settings/appearance";
import { useVrcxStore } from "../stores/vrcx";

export type PagedDataTableOptions = {
  getTotalItems?: () => number;
  isClampedToMaxTableSize?: boolean;
};

export function clampToMaxTableSize(length: number, max: number): number {
  return length > max && length < max + 51 ? max : length;
}

export function usePagedDataTable<TData extends RowData>(tableOptions: VrcxTableOptions<TData>, pagedOptions: PagedDataTableOptions = {}) {
  const appearanceSettingsStore = useAppearanceSettingsStore();
  const vrcxStore = useVrcxStore();
  const { getTotalItems, isClampedToMaxTableSize = false } = pagedOptions;
  tableOptions.initialPagination ??= { pageIndex: 0, pageSize: appearanceSettingsStore.tablePageSize };

  const result = useVrcxVueTable<TData>(tableOptions);

  const pageSizes = computed(() => appearanceSettingsStore.tablePageSizes);

  const totalItems = computed(() => {
    const length = getTotalItems ? getTotalItems() : result.table.getFilteredRowModel().rows.length;
    return isClampedToMaxTableSize ? clampToMaxTableSize(length, vrcxStore.maxTableSize) : length;
  });

  function handlePageSizeChange(size: number): void {
    result.pagination.value = {
      ...result.pagination.value,
      pageIndex: 0,
      pageSize: size,
    };
  }

  return { ...result, pageSizes, totalItems, handlePageSizeChange };
}
