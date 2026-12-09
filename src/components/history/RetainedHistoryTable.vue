<template>
  <DataTableLayout
    class="min-w-0"
    :table="table.table"
    :loading="isLoading"
    :total-items="filteredItems.length"
    :auto-height="autoHeight"
    :enable-column-reorder="false"
    :enable-column-visibility="false"
    :aria-busy="isLoading || isLoadingMore"
    data-testid="retained-history-table"
  >
    <template #toolbar>
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-1.5">
          <TooltipWrapper side="bottom" :content="t('common.actions.refresh')">
            <Button
              class="rounded-full"
              variant="ghost"
              size="icon-sm"
              :aria-label="t('common.actions.refresh')"
              :disabled="isLoading || isLoadingMore"
              data-testid="retained-history-refresh"
              @click="reload"
            >
              <Spinner v-if="isLoading" />
              <RefreshCw v-else />
            </Button>
          </TooltipWrapper>
          <span class="truncate text-sm tabular-nums" data-testid="retained-history-count">
            {{ t("dialog.user.worlds.total_count", { count: filteredItems.length }) }}
          </span>
          <Button
            v-if="hasMore"
            size="sm"
            variant="outline"
            class="shrink-0"
            :disabled="isLoading || isLoadingMore"
            data-testid="retained-history-load-more"
            @click="loadMore"
          >
            <Spinner v-if="isLoadingMore" />
            {{ t("common.load_more") }}
          </Button>
        </div>
        <InputGroupField
          v-model="search"
          :maxlength="MAX_FILTER_LENGTH"
          :placeholder="t('dialog.user.where_seen.search_placeholder')"
          size="sm"
          clearable
          class="w-40 min-w-0"
          data-testid="retained-history-search"
        />
      </div>
      <div v-if="hasError && filteredItems.length > 0" role="alert" class="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm">
        {{ t("view.tools.people_patterns.load_failed") }}
        <Button size="sm" variant="outline" @click="reload">{{ t("common.actions.retry") }}</Button>
      </div>
    </template>
    <template #empty>
      <div v-if="hasError" role="alert" class="flex flex-wrap items-center justify-center gap-2 p-3 text-sm">
        {{ t("view.tools.people_patterns.load_failed") }}
        <Button size="sm" variant="outline" @click="reload">{{ t("common.actions.retry") }}</Button>
      </div>
      <DataTableEmpty v-else-if="!isLoading" :type="items.length === 0 ? 'nodata' : 'nomatch'" />
    </template>
  </DataTableLayout>
</template>

<script setup lang="ts">
import { computed, h, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Image, RefreshCw } from "lucide-vue-next";

import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import DataTableLayout from "@/components/ui/data-table/DataTableLayout.vue";
import InputGroupField from "@/components/ui/input-group/InputGroupField.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import TooltipWrapper from "@/components/ui/tooltip/TooltipWrapper.vue";
import Location from "@/components/Location.vue";
import { showAvatarDialog } from "@/coordinators/avatar-coordinator";
import { formatDateFilter } from "@/coordinators/date-coordinator";
import { useVrcxVueTable, type VrcxColumn } from "@/lib/table/use-vrcx-vue-table";
import { retainedEvents, type HistoryCursor, type HistoryRow } from "@/services/database/retained-events";
import { MAX_FILTER_LENGTH } from "@/shared/utils/instance-sightings";
import { logError } from "@/stores/vrcx-messages";
import { sortButton } from "@/views/Tools/table-cells.tsx";
import ProfileHistoryTags from "./ProfileHistoryTags.vue";
import { historyText } from "./history-text";

type HistoryItem = {
  id: number;
  at: string;
  date: string;
  title: string;
  titleTooltip: string;
  isUnknownTitle: boolean;
  detail: string;
  avatarId: string;
  location: string;
  worldName: string;
  groupName: string;
  tags: string[] | undefined;
  image: string;
};

const BATCH_SIZE = 500;
const PAGE_SIZE = 25;

const props = withDefaults(
  defineProps<{
    kind: "avatar" | "profile" | "platform" | "favorite";
    userId?: string | undefined;
    displayName?: string | undefined;
    autoHeight?: boolean;
  }>(),
  {
    userId: undefined,
    displayName: undefined,
    autoHeight: false,
  }
);

const { t } = useI18n();
const rows = shallowRef<HistoryRow[]>([]);
const search = ref("");
const isLoading = ref(false);
const isLoadingMore = ref(false);
const hasMore = ref(false);
const hasError = ref(false);
const cursor = shallowRef<HistoryCursor | null>(null);
let revision = 0;

const columnLabel = computed(() =>
  t(
    { avatar: "table.playerList.avatar", profile: "dialog.retained_history.profile", platform: "table.playerList.platform", favorite: "nav_tooltip.favorites" }[
      props.kind
    ]
  )
);

const items = computed<HistoryItem[]>(() =>
  rows.value.map((row) => {
    let title = row.detail;
    let titleTooltip = "";
    let isUnknownTitle = false;
    let detail = "";
    let avatarId = "";
    let image = "";
    let location = "";
    let tags: string[] | undefined;
    switch (props.kind) {
      case "avatar": {
        avatarId = historyText(row.data, "avatarId");
        const resolvedName = historyText(row.data, "avatarName") || row.detail;
        if (resolvedName) {
          title = resolvedName;
        } else {
          title = t("dialog.retained_history.unknown_avatar");
          titleTooltip = avatarId || title;
          isUnknownTitle = true;
        }
        image = historyText(row.data, "thumbnailImageUrl") || historyText(row.data, "imageUrl");
        location = historyText(row.data, "location");
        break;
      }
      case "profile": {
        if (row.detail === "bio") title = t("dialog.user.info.bio");
        if (row.detail === "pronouns") title = t("dialog.user.pronouns");
        if (row.detail === "tags") title = t("dialog.avatar.info.tags");
        if (row.detail === "tags" && Array.isArray(row.data)) tags = row.data.filter((tag: unknown) => typeof tag === "string");
        else detail = typeof row.data === "string" && row.data ? row.data : t("dialog.retained_history.cleared");
        break;
      }
      case "platform": {
        const platform = historyText(row.data, "platform");
        title = ["standalonewindows", "android", "ios"].includes(platform) ? t(`view.tools.instance_browser.platform_${platform}`) : platform;
        detail = row.detail === "Online" ? t("dialog.user.status.online") : row.detail === "Offline" ? t("dialog.user.status.offline") : row.detail;
        break;
      }
      case "favorite": {
        const action = historyText(row.data, "action");
        const name = historyText(row.data, "name") || row.subject;
        title = action === "add" ? t("dialog.retained_history.added", { name }) : action === "remove" ? t("dialog.retained_history.removed", { name }) : name;
        const type = row.detail.replace(/^remote-/, "");
        const group = historyText(row.data, "group");
        const typeLabel =
          type === "friend" ? t("view.tools.people_patterns.friend") : type === "world" || type === "avatar" ? t(`view.tools.jams.${type}`) : type;
        detail = [t(row.detail.startsWith("remote-") ? "dialog.favorite.vrchat_favorites" : "dialog.favorite.local_favorites"), typeLabel, group]
          .filter(Boolean)
          .join(" · ");
        break;
      }
    }
    return {
      id: row.id,
      at: row.createdAt,
      date: formatDateFilter(row.createdAt, "long"),
      title,
      titleTooltip: titleTooltip || title,
      isUnknownTitle,
      detail,
      avatarId,
      location,
      worldName: historyText(row.data, "worldName"),
      groupName: historyText(row.data, "groupName"),
      tags,
      image,
    };
  })
);

const filteredItems = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return items.value;
  return items.value.filter((item) =>
    [item.title, item.detail, item.worldName, item.groupName, item.location, ...(item.tags ?? [])].some((part) => part.toLowerCase().includes(query))
  );
});

function renderContentCell(item: HistoryItem) {
  const titleNode =
    props.kind === "avatar" && item.avatarId
      ? h(
          "button",
          {
            type: "button",
            class: [
              "block min-w-0 max-w-full cursor-pointer truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
              item.isUnknownTitle ? "text-muted-foreground" : "",
            ],
            title: item.titleTooltip,
            "data-testid": "retained-avatar-link",
            onClick: () => showAvatarDialog(item.avatarId),
          },
          item.title
        )
      : h("span", { class: ["block truncate", item.isUnknownTitle ? "text-muted-foreground" : ""], title: item.titleTooltip }, item.title);

  const detailNode = item.location
    ? h("div", { class: "min-w-0 text-xs text-muted-foreground", title: item.location }, [
        h(Location, {
          location: item.location,
          hint: item.worldName,
          grouphint: item.groupName,
          canFetchNames: false,
          hasFullTextTooltip: true,
          enableContextMenu: true,
        }),
      ])
    : item.tags
      ? h(ProfileHistoryTags, { tags: item.tags })
      : item.detail
        ? h("span", { class: "block truncate text-xs text-muted-foreground", title: item.detail }, item.detail)
        : null;

  const avatarNode =
    props.kind === "avatar"
      ? h(
          Avatar,
          { class: "size-7 shrink-0 rounded" },
          {
            default: () => [
              item.image ? h(AvatarImage, { src: item.image, class: "object-cover" }) : null,
              h(AvatarFallback, { class: "rounded" }, { default: () => h(Image, { class: "size-4 text-muted-foreground", "aria-hidden": "true" }) }),
            ],
          }
        )
      : null;

  return h("div", { class: "flex min-w-0 items-center gap-2 pl-2" }, [avatarNode, h("div", { class: "min-w-0 flex-1" }, [titleNode, detailNode])]);
}

const columns = computed<VrcxColumn<HistoryItem>[]>(() => [
  {
    id: "at",
    accessorKey: "at",
    size: 170,
    minSize: 130,
    meta: { tdClass: "align-top", label: () => t("table.friendLog.date") },
    header: ({ column }) => sortButton(column, t("table.friendLog.date")),
    cell: ({ row }) =>
      h("time", { class: "block whitespace-normal wrap-anywhere pl-2 tabular-nums", datetime: row.original.at, title: row.original.date }, row.original.date),
  },
  {
    id: "title",
    accessorKey: "title",
    size: 280,
    minSize: 180,
    meta: { stretch: true, label: () => columnLabel.value },
    header: ({ column }) => sortButton(column, columnLabel.value),
    cell: ({ row }) => renderContentCell(row.original),
  },
]);

const table = useVrcxVueTable({
  persistKey: `retainedHistory:${props.kind}`,
  get data() {
    return filteredItems.value;
  },
  columns,
  getRowId: (entry) => String(entry.id),
  initialSorting: [{ id: "at", desc: true }],
  initialPagination: { pageIndex: 0, pageSize: PAGE_SIZE },
  tableOptions: { autoResetPageIndex: false },
});

watch(search, () => {
  table.pagination.value = { ...table.pagination.value, pageIndex: 0 };
});

function read(before: HistoryCursor | null) {
  const beforeId = before?.id ?? null;
  if (props.kind === "favorite") return retainedEvents.getFavoriteHistory(BATCH_SIZE, beforeId);
  if (!props.userId) return Promise.resolve([]);
  if (props.kind === "profile") return retainedEvents.getProfileHistory(props.userId, BATCH_SIZE, beforeId);
  if (props.kind === "platform") return retainedEvents.getFriendPlatformHistory(props.userId, BATCH_SIZE, beforeId);
  return retainedEvents.getPlayerAvatarHistory(props.userId, BATCH_SIZE, before, props.displayName);
}

async function load(before: HistoryCursor | null = null) {
  const isAppending = before !== null;
  if (isAppending && (isLoading.value || isLoadingMore.value || !hasMore.value)) {
    return;
  }
  const current = ++revision;
  if (isAppending) {
    isLoadingMore.value = true;
  } else {
    isLoading.value = true;
    isLoadingMore.value = false;
  }
  hasError.value = false;
  try {
    const page = await read(before);
    if (current !== revision) return;
    const last = page.at(-1);
    if (last || !isAppending) cursor.value = last ? { id: last.id, createdAt: last.createdAt } : null;
    if (isAppending) {
      const seen = new Set(rows.value.map((row) => row.id));
      const fresh = page.filter((row) => !seen.has(row.id));
      rows.value = [...rows.value, ...fresh];
      hasMore.value = page.length === BATCH_SIZE && fresh.length > 0;
    } else {
      rows.value = page;
      hasMore.value = page.length === BATCH_SIZE;
    }
  } catch (error) {
    if (current === revision) {
      hasError.value = true;
      logError(error);
    }
  } finally {
    if (current === revision) {
      isLoading.value = false;
      isLoadingMore.value = false;
    }
  }
}

function reload() {
  void load().catch(logError);
}

function loadMore() {
  if (cursor.value === null) {
    return;
  }
  void load(cursor.value).catch(logError);
}

watch(
  () => [props.kind, props.userId, props.displayName],
  () => {
    rows.value = [];
    cursor.value = null;
    search.value = "";
    hasMore.value = false;
    table.pagination.value = { ...table.pagination.value, pageIndex: 0 };
    void load().catch(logError);
  },
  { immediate: true }
);
</script>
