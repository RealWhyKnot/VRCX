<template>
  <div class="x-container x-container-auto-height">
    <DataTableLayout
      :table="table"
      :loading="isTableLoading"
      auto-height
      :page-sizes="pageSizes"
      :total-items="totalItems"
      :on-page-size-change="handlePageSizeChange"
    >
      <template #toolbar>
        <LogTableToolbar v-model:search="notificationTable.filters[1].value" :search-placeholder="t('view.notification.search_placeholder')">
          <template #filters>
            <Select multiple :model-value="notificationTable.filters[0].value" @update:model-value="setNotificationTypeFilter">
              <SelectTrigger class="w-full flex-1 max-w-1/2 min-w-50">
                <SelectValue :placeholder="t('view.notification.filter_placeholder')" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem v-for="type in notificationFilterTypes" :key="type" :value="type">
                    {{ t("view.notification.filters." + type) }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </template>
          <template #actions>
            <TooltipWrapper side="bottom" :content="t('view.notification.refresh_tooltip')">
              <Button
                class="rounded-full"
                variant="ghost"
                size="icon-sm"
                :disabled="isNotificationsLoading"
                :aria-label="t('view.notification.refresh_tooltip')"
                @click="refreshNotifications()"
              >
                <Spinner v-if="isNotificationsLoading" />
                <RefreshCw v-else />
              </Button>
            </TooltipWrapper>
          </template>
        </LogTableToolbar>
      </template>
    </DataTableLayout>
    <SendInviteResponseDialog
      v-model:send-invite-response-dialog="sendInviteResponseDialog"
      v-model:send-invite-response-dialog-visible="sendInviteResponseDialogVisible"
    />
    <SendInviteRequestResponseDialog
      v-model:send-invite-response-dialog="sendInviteResponseDialog"
      v-model:send-invite-request-response-dialog-visible="sendInviteRequestResponseDialogVisible"
    />
  </div>
</template>

<script setup lang="ts">
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectGroup from "@/components/ui/select/SelectGroup.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import { computed, onMounted, ref } from "vue";
import Button from "@/components/ui/button/Button.vue";
import { RefreshCw } from "lucide-vue-next";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import dayjs from "dayjs";

import { useGalleryStore } from "../../stores/gallery";
import { useInviteStore } from "../../stores/invite";
import { useNotificationStore } from "../../stores/notification";
import { logFailure } from "../../stores/log-failure";
import DataTableLayout from "../../components/ui/data-table/DataTableLayout.vue";
import { convertFileUrlToImageUrl } from "../../shared/utils/common";
import { createColumns } from "./columns.tsx";
import type { NotificationRow } from "./notification-column-types";
import { usePagedDataTable } from "../../composables/use-paged-data-table";
import LogTableToolbar from "../../components/ui/data-table/LogTableToolbar.vue";
import { notificationFilterTypes } from "../../shared/constants/notification-filters";

import SendInviteRequestResponseDialog from "./dialogs/SendInviteRequestResponseDialog.vue";
import SendInviteResponseDialog from "./dialogs/SendInviteResponseDialog.vue";
import type { InviteResponseSelection } from "./dialogs/send-invite-response-columns.tsx";

defineOptions({ name: "NotificationView" });

const { refreshInviteMessageTableData } = useInviteStore();
const { clearInviteImageUpload } = useGalleryStore();
const { notificationTable, isNotificationsLoading, isNotificationFilterReady } = storeToRefs(useNotificationStore());
const isTableLoading = computed(() => isNotificationsLoading.value || !isNotificationFilterReady.value);
const {
  refreshNotifications,
  acceptFriendRequestNotification,
  hideNotification,
  hideNotificationPrompt,
  acceptRequestInvite,
  sendNotificationResponse,
  deleteNotificationLog,
  deleteNotificationLogPrompt,
  openNotificationLink,
  markAllAsSeen,
  setNotificationTypeFilter,
} = useNotificationStore();
const { showFullscreenImageDialog } = useGalleryStore();

const { t } = useI18n();

type CreatedAtSource = { created_at?: unknown; createdAt?: unknown };
type NotificationFilterValue = { prop: string | string[]; value: string | string[] };

function getNotificationCreatedAt(row: CreatedAtSource): string {
  if (typeof row.created_at === "string" && row.created_at.length > 0) {
    return row.created_at;
  }
  if (typeof row.createdAt === "string" && row.createdAt.length > 0) {
    return row.createdAt;
  }
  return "";
}

function getNotificationCreatedAtTs(row: CreatedAtSource): number {
  const createdAtRaw = row.created_at ?? row.createdAt;
  if (typeof createdAtRaw === "number") {
    const ts = createdAtRaw > 1_000_000_000_000 ? createdAtRaw : createdAtRaw * 1000;
    return Number.isFinite(ts) ? ts : 0;
  }

  const createdAt = getNotificationCreatedAt(row);
  const ts = dayjs(createdAt).valueOf();
  return Number.isFinite(ts) ? ts : 0;
}

function isEmptyFilterValue(value: unknown): boolean {
  return Array.isArray(value) ? value.length === 0 : !value;
}

function applyFilter(row: Record<string, unknown>, filter: NotificationFilterValue): boolean {
  if (Array.isArray(filter.prop)) {
    return filter.prop.some((propItem) => applyFilter(row, { prop: propItem, value: filter.value }));
  }

  const cellValue = row[filter.prop];
  if (typeof cellValue !== "string" && typeof cellValue !== "number" && typeof cellValue !== "boolean") {
    return false;
  }

  if (Array.isArray(filter.value)) {
    return filter.value.some((val) => String(cellValue).toLowerCase() === val.toLowerCase());
  }
  return String(cellValue).toLowerCase().includes(filter.value.toLowerCase());
}

const notificationDisplayData = computed(() => {
  if (!isNotificationFilterReady.value) {
    return [];
  }
  const rawData = notificationTable.value.data;
  const activeFilters = notificationTable.value.filters.filter((filter) => !isEmptyFilterValue(filter.value));

  if (activeFilters.length === 0) {
    return rawData.slice();
  }

  return rawData.filter((row) => activeFilters.every((filter) => applyFilter(row, filter)));
});

const columns = createColumns({
  getNotificationCreatedAt,
  getNotificationCreatedAtTs,
  openNotificationLink,
  showFullscreenImageDialog: (imageUrl) => showFullscreenImageDialog(imageUrl, ""),
  getSmallThumbnailUrl,
  acceptFriendRequestNotification,
  showSendInviteResponseDialog,
  showSendInviteRequestResponseDialog,
  acceptRequestInvite,
  sendNotificationResponse,
  hideNotification: (row) => {
    void hideNotification(row).catch(logFailure("Hiding notification failed:"));
  },
  hideNotificationPrompt,
  deleteNotificationLog,
  deleteNotificationLogPrompt,
});

const { table, pageSizes, totalItems, handlePageSizeChange } = usePagedDataTable<NotificationRow>(
  {
    persistKey: "notifications",
    get data() {
      return notificationDisplayData.value;
    },
    columns,
    getRowId: (row) => row.id ?? `${row.type}:${row.senderUserId ?? ""}:${row.created_at}`,
    initialSorting: [{ id: "created_at", desc: true }],
    tableOptions: {
      autoResetPageIndex: false,
    },
  },
  { isClampedToMaxTableSize: true }
);

const sendInviteResponseDialog = ref<InviteResponseSelection>({
  messageSlot: {},
  invite: {},
});

const sendInviteResponseDialogVisible = ref(false);

const sendInviteRequestResponseDialogVisible = ref(false);

function getSmallThumbnailUrl(url: string) {
  return convertFileUrlToImageUrl(url);
}

function showSendInviteResponseDialog(invite: NotificationRow) {
  sendInviteResponseDialog.value.invite = invite;
  sendInviteResponseDialog.value.messageSlot = {};
  refreshInviteMessageTableData("response");
  clearInviteImageUpload();
  sendInviteResponseDialogVisible.value = true;
}

function showSendInviteRequestResponseDialog(invite: NotificationRow) {
  sendInviteResponseDialog.value.invite = invite;
  sendInviteResponseDialog.value.messageSlot = {};
  refreshInviteMessageTableData("requestResponse");
  clearInviteImageUpload();
  sendInviteRequestResponseDialogVisible.value = true;
}

onMounted(() => {
  markAllAsSeen();
});
</script>
