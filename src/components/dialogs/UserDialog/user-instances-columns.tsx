import { Info } from "lucide-vue-next";

import Button from "../../ui/button/Button.vue";
import TooltipWrapper from "../../ui/tooltip/TooltipWrapper.vue";
import { i18n } from "../../../plugins/i18n";
import type { WhereSeenEntry } from "../../../shared/utils/where-seen";
import { personButton } from "../../../views/Tools/people-patterns-columns.tsx";
import { dateCell, sortButton } from "../../../views/Tools/table-cells.tsx";
import type { VrcxColumn } from "../../../views/FriendList/vrcx-column";

const { t } = i18n.global;

const MAX_FRIENDS_SHOWN = 2;

type InstanceColumnsOptions = {
  onOpenWorld: (location: string) => void;
  onOpenUser: (userId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onOpenInfo: (location: string) => void;
};

function creatorCell(entry: WhereSeenEntry, { onOpenUser, onOpenGroup }: InstanceColumnsOptions) {
  const label = entry.creatorName || entry.creatorId;
  if (entry.creatorId.startsWith("grp_")) {
    return personButton(entry.creatorId, label, onOpenGroup);
  }
  if (entry.creatorId.startsWith("usr_")) {
    return personButton(entry.creatorId, label, onOpenUser);
  }
  return null;
}

function friendsCell(entry: WhereSeenEntry, onOpenUser: (userId: string) => void) {
  const { friends } = entry;
  const extra = friends.length - MAX_FRIENDS_SHOWN;
  return (
    <div class="flex min-w-0 items-center gap-1" data-testid="instances-friends">
      {friends.slice(0, MAX_FRIENDS_SHOWN).map((friend, index) => (
        <span key={friend.userId} class="flex min-w-0 max-w-24">
          {personButton(friend.userId, friend.displayName, onOpenUser)}
          {index < Math.min(friends.length, MAX_FRIENDS_SHOWN) - 1 ? <span class="text-muted-foreground">,</span> : null}
        </span>
      ))}
      {extra > 0 ? (
        <span
          class="shrink-0 text-xs text-muted-foreground tabular-nums"
          title={friends.map((friend) => friend.displayName).join(", ")}
          data-testid="instances-friends-extra"
        >
          +{extra}
        </span>
      ) : null}
    </div>
  );
}

function createInstanceColumns(options: InstanceColumnsOptions): VrcxColumn<WhereSeenEntry>[] {
  return [
    {
      accessorKey: "lastAt",
      size: 112,
      minSize: 96,
      meta: { label: () => t("table.previous_instances.date") },
      header: ({ column }) => sortButton(column, t("table.previous_instances.date")),
      cell: ({ row }) => dateCell(row.original.lastAt, ""),
    },
    {
      id: "world",
      accessorFn: (entry) => entry.worldName || entry.worldId,
      size: 170,
      minSize: 120,
      meta: { stretch: true, label: () => t("table.previous_instances.world") },
      header: ({ column }) => sortButton(column, t("table.previous_instances.world")),
      cell: ({ row }) => (
        <div class="flex min-w-0 flex-col pl-2">
          <div class="flex min-w-0">{personButton(row.original.location, row.original.worldName || row.original.worldId, options.onOpenWorld)}</div>
          <span class="truncate text-xs text-muted-foreground tabular-nums" data-testid="instances-kind">
            {t(`dialog.user.where_seen.${row.original.kind}`)}
            {row.original.times > 1 ? ` · ${t("dialog.user.where_seen.times", { count: row.original.times })}` : ""}
          </span>
        </div>
      ),
    },
    {
      id: "creator",
      accessorFn: (entry) => entry.creatorName || entry.creatorId,
      size: 160,
      minSize: 130,
      meta: { label: () => t("table.previous_instances.instance_creator") },
      header: ({ column }) => sortButton(column, t("table.previous_instances.instance_creator")),
      cell: ({ row }) => <div class="flex min-w-0 pl-2">{creatorCell(row.original, options)}</div>,
    },
    {
      id: "friends",
      accessorFn: (entry) => entry.friends.length,
      size: 140,
      minSize: 100,
      meta: { label: () => t("dialog.user.where_seen.friends") },
      header: ({ column }) => sortButton(column, t("dialog.user.where_seen.friends")),
      cell: ({ row }) => <div class="pl-2">{friendsCell(row.original, options.onOpenUser)}</div>,
    },
    {
      id: "action",
      size: 44,
      minSize: 44,
      enableSorting: false,
      meta: { label: () => t("table.previous_instances.action") },
      header: () => null,
      cell: ({ row }) =>
        row.original.hasDetails ? (
          <div class="flex justify-center">
            <TooltipWrapper side="left" content={t("dialog.user.where_seen.instance_info")}>
              <Button
                variant="ghost"
                size="icon-sm"
                class="rounded-full"
                aria-label={t("dialog.user.where_seen.instance_info")}
                data-testid="instances-info"
                onClick={() => options.onOpenInfo(row.original.location)}
              >
                <Info />
              </Button>
            </TooltipWrapper>
          </div>
        ) : null,
    },
  ];
}

export { createInstanceColumns };
