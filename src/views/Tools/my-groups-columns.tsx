import { LogOut } from "lucide-vue-next";

import Button from "../../components/ui/button/Button.vue";
import TooltipWrapper from "../../components/ui/tooltip/TooltipWrapper.vue";
import { formatDateFilter } from "../../coordinators/date-coordinator";
import { i18n } from "../../plugins/i18n";
import { timeToText } from "../../shared/utils/base/format";
import { convertFileUrlToImageUrl } from "../../shared/utils/common";
import type { GroupOverviewRow } from "../../shared/utils/group-overview";
import type { VrcxColumn } from "../FriendList/vrcx-column";
import { countCell, dateCell, sortButton } from "./table-cells.tsx";

const { t } = i18n.global;

type MyGroupsColumnsOptions = {
  onOpen: (groupId: string) => void;
  onLeave: (groupId: string) => void;
};

export const createColumns = ({ onOpen, onLeave }: MyGroupsColumnsOptions): VrcxColumn<GroupOverviewRow>[] => [
  {
    id: "spacer",
    header: () => null,
    enableSorting: false,
    size: 20,
    minSize: 0,
    maxSize: 20,
    cell: () => null,
  },
  {
    accessorKey: "name",
    size: 150,
    minSize: 120,
    meta: { stretch: true, label: () => t("view.tools.my_groups.group") },
    header: ({ column }) => sortButton(column, t("view.tools.my_groups.group")),
    cell: ({ row }) => (
      <button
        type="button"
        class="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm pl-2 text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        title={row.original.name}
        data-testid="group-name"
        onClick={() => onOpen(row.original.id)}
      >
        <span class="size-6 shrink-0 overflow-hidden rounded-sm bg-muted">
          {row.original.iconUrl ? <img src={convertFileUrlToImageUrl(row.original.iconUrl)} alt="" loading="lazy" class="size-full object-cover" /> : null}
        </span>
        <span class="min-w-0 truncate">{row.original.name}</span>
      </button>
    ),
  },
  {
    accessorKey: "memberCount",
    size: 114,
    meta: { label: () => t("view.tools.my_groups.members") },
    header: ({ column }) => sortButton(column, t("view.tools.my_groups.members")),
    cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.memberCount.toLocaleString()}</span>,
  },
  {
    accessorKey: "notificationCount",
    size: 146,
    meta: { label: () => t("view.tools.my_groups.notifications") },
    header: ({ column }) => sortButton(column, t("view.tools.my_groups.notifications")),
    cell: ({ row }) =>
      countCell(
        row.original.notificationCount,
        row.original.lastNotificationAt ? `${t("view.tools.my_groups.last_notification")}: ${formatDateFilter(row.original.lastNotificationAt, "long")}` : "",
        row.original.lastNotificationAt ? formatDateFilter(row.original.lastNotificationAt, "short") : ""
      ),
  },
  {
    accessorKey: "visitCount",
    size: 128,
    meta: { label: () => t("view.tools.my_groups.visits") },
    header: ({ column }) => sortButton(column, t("view.tools.my_groups.visits")),
    cell: ({ row }) =>
      countCell(
        row.original.visitCount,
        row.original.timeSpent > 0 ? `${t("view.tools.my_groups.time_spent")}: ${timeToText(row.original.timeSpent)}` : "",
        row.original.timeSpent > 0 ? timeToText(row.original.timeSpent) : ""
      ),
  },
  {
    accessorKey: "lastVisitAt",
    size: 118,
    meta: { label: () => t("view.tools.my_groups.last_visit") },
    header: ({ column }) => sortButton(column, t("view.tools.my_groups.last_visit")),
    cell: ({ row }) => dateCell(row.original.lastVisitAt, t("view.tools.my_groups.never")),
  },
  {
    id: "action",
    size: 64,
    maxSize: 64,
    enableSorting: false,
    meta: { class: "w-16 max-w-16 text-right", label: () => t("view.tools.my_groups.leave") },
    header: () => null,
    cell: ({ row }) => (
      <div class="flex justify-end">
        {row.original.canLeave ? (
          <TooltipWrapper side="left" content={t("view.tools.my_groups.leave")}>
            <Button
              size="icon-sm"
              variant="ghost"
              class="rounded-full text-destructive hover:text-destructive"
              aria-label={t("view.tools.my_groups.leave")}
              data-testid="group-leave"
              onClick={() => onLeave(row.original.id)}
            >
              <LogOut />
            </Button>
          </TooltipWrapper>
        ) : (
          <span class="pr-2 text-xs text-muted-foreground">{t("view.tools.my_groups.owner")}</span>
        )}
      </div>
    ),
  },
];
