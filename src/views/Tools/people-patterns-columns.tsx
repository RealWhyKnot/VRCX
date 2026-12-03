import type { RowData } from "@tanstack/vue-table";
import { History } from "lucide-vue-next";

import Badge from "../../components/ui/badge/Badge.vue";
import Location from "../../components/Location.vue";
import { i18n } from "../../plugins/i18n";
import { timeToText } from "../../shared/utils/base/format";
import type { SightingFilters } from "../../shared/utils/instance-sightings";
import type { Gathering, OnlineOverlap, RepeatEncounter, SpottedPerson, TopInstanceHost, VoteKick } from "../../shared/utils/people-patterns";
import type { VrcxColumn } from "../FriendList/vrcx-column";
import { dateCell, sortButton } from "./table-cells.tsx";

const { t } = i18n.global;

const MAX_NAMES_SHOWN = 6;

type PeopleColumnsOptions = {
  onOpenUser: (userId: string) => void;
};

type VoteKickColumnsOptions = {
  onLookUp: (displayName: string) => void;
};

type HostColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onOpenInstanceLog: (filters: Partial<SightingFilters>) => void;
};

type SpottedColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenInstanceLog: (filters: Partial<SightingFilters>) => void;
};

function spacer<TRow extends RowData>(): VrcxColumn<TRow> {
  return {
    id: "spacer",
    header: () => null,
    enableSorting: false,
    size: 20,
    minSize: 0,
    maxSize: 20,
    cell: () => null,
  };
}

function personButton(id: string, displayName: string, onOpenUser: (userId: string) => void) {
  return (
    <button
      type="button"
      class="min-w-0 max-w-full cursor-pointer truncate rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      title={displayName}
      data-testid="person-name"
      onClick={() => onOpenUser(id)}
    >
      {displayName}
    </button>
  );
}

function durationCell(milliseconds: number) {
  return <span class="pl-2 tabular-nums">{timeToText(milliseconds)}</span>;
}

function shareCell(percent: number) {
  return <span class="pl-2 tabular-nums">{percent}%</span>;
}

function createRepeatColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<RepeatEncounter>[] {
  return [
    spacer<RepeatEncounter>(),
    {
      accessorKey: "displayName",
      size: 200,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.name") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.name")),
      cell: ({ row }) => <div class="flex min-w-0 pl-2">{personButton(row.original.id, row.original.displayName, onOpenUser)}</div>,
    },
    {
      accessorKey: "placeCount",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.instances") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.instances")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.placeCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "timeTogether",
      size: 160,
      meta: { label: () => t("view.tools.people_patterns.time_together") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.time_together")),
      cell: ({ row }) => durationCell(row.original.timeTogether),
    },
    {
      accessorKey: "lastSeenAt",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.last_seen") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.last_seen")),
      cell: ({ row }) => dateCell(row.original.lastSeenAt, ""),
    },
  ];
}

function createGatheringColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<Gathering>[] {
  return [
    spacer<Gathering>(),
    {
      accessorKey: "startedAt",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.when") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.when")),
      cell: ({ row }) => dateCell(row.original.startedAt, ""),
    },
    {
      accessorKey: "worldName",
      size: 200,
      minSize: 120,
      meta: { label: () => t("view.tools.people_patterns.world") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.world")),
      cell: ({ row }) => (
        <div class="w-full min-w-0 truncate pl-2" data-testid="gathering-world">
          <Location location={row.original.id} hint={row.original.worldName} grouphint={row.original.groupName} enableContextMenu />
        </div>
      ),
    },
    {
      accessorKey: "peopleCount",
      size: 230,
      minSize: 160,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.friends") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.friends")),
      cell: ({ row }) => (
        <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pl-2" data-testid="gathering-people">
          {row.original.people.slice(0, MAX_NAMES_SHOWN).map((person) => (
            <span key={person.id} class="flex max-w-40 min-w-0">
              {personButton(person.id, person.displayName, onOpenUser)}
            </span>
          ))}
          {row.original.peopleCount > MAX_NAMES_SHOWN ? (
            <span class="shrink-0 text-xs text-muted-foreground tabular-nums" title={row.original.names}>
              +{row.original.peopleCount - MAX_NAMES_SHOWN}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "timeTogether",
      size: 160,
      meta: { label: () => t("view.tools.people_patterns.time_together") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.time_together")),
      cell: ({ row }) => durationCell(row.original.timeTogether),
    },
  ];
}

function createOverlapColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<OnlineOverlap>[] {
  return [
    spacer<OnlineOverlap>(),
    {
      accessorKey: "displayName",
      size: 200,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.friend") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.friend")),
      cell: ({ row }) => <div class="flex min-w-0 pl-2">{personButton(row.original.id, row.original.displayName, onOpenUser)}</div>,
    },
    {
      accessorKey: "timeTogether",
      size: 170,
      meta: { label: () => t("view.tools.people_patterns.online_together") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.online_together")),
      cell: ({ row }) => durationCell(row.original.timeTogether),
    },
    {
      accessorKey: "theirShare",
      size: 150,
      meta: { label: () => t("view.tools.people_patterns.their_share") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.their_share")),
      cell: ({ row }) => shareCell(row.original.theirShare),
    },
    {
      accessorKey: "myShare",
      size: 150,
      meta: { label: () => t("view.tools.people_patterns.my_share") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.my_share")),
      cell: ({ row }) => shareCell(row.original.myShare),
    },
  ];
}

function createVoteKickColumns({ onLookUp }: VoteKickColumnsOptions): VrcxColumn<VoteKick>[] {
  return [
    spacer<VoteKick>(),
    {
      accessorKey: "at",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.when") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.when")),
      cell: ({ row }) => dateCell(row.original.at, ""),
    },
    {
      accessorKey: "displayName",
      size: 200,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.who") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.who")),
      cell: ({ row }) => (
        <div class="flex min-w-0 pl-2">{row.original.displayName ? personButton(row.original.displayName, row.original.displayName, onLookUp) : null}</div>
      ),
    },
    {
      accessorKey: "outcome",
      size: 150,
      meta: { label: () => t("view.tools.people_patterns.result") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.result")),
      cell: ({ row }) => (
        <span class="pl-2" data-testid="vote-outcome">
          {t(`view.tools.people_patterns.outcome_${row.original.outcome}`)}
        </span>
      ),
    },
    {
      accessorKey: "worldName",
      size: 220,
      minSize: 120,
      meta: { label: () => t("view.tools.people_patterns.world") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.world")),
      cell: ({ row }) => (
        <span class="block min-w-0 truncate pl-2" title={row.original.worldName}>
          {row.original.worldName || t("view.tools.people_patterns.unknown_world")}
        </span>
      ),
    },
  ];
}

function instanceLogButton(onClick: () => void, testId: string) {
  const label = t("view.tools.people_patterns.open_instance_log");
  return (
    <button
      type="button"
      class="ml-1 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      title={label}
      aria-label={label}
      data-testid={testId}
      onClick={onClick}
    >
      <History class="size-3.5" />
    </button>
  );
}

function hostButton(row: TopInstanceHost, { onOpenUser, onOpenGroup }: HostColumnsOptions) {
  const label = row.creatorName || row.creatorId;
  if (row.creatorId.startsWith("usr_")) {
    return personButton(row.creatorId, label, onOpenUser);
  }
  if (row.creatorId.startsWith("grp_")) {
    return personButton(row.creatorId, label, onOpenGroup);
  }
  return (
    <span class="min-w-0 truncate" title={label}>
      {label}
    </span>
  );
}

function worldTextCell(worldName: string, worldId: string) {
  const label = worldName || worldId || t("view.tools.people_patterns.unknown_world");
  return (
    <span class="block min-w-0 truncate pl-2" title={label}>
      {label}
    </span>
  );
}

function createHostColumns(options: HostColumnsOptions): VrcxColumn<TopInstanceHost>[] {
  return [
    spacer<TopInstanceHost>(),
    {
      accessorKey: "creatorName",
      size: 210,
      minSize: 130,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.host") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.host")),
      cell: ({ row }) => (
        <div class="flex min-w-0 items-center pl-2">
          {hostButton(row.original, options)}
          {instanceLogButton(() => options.onOpenInstanceLog({ creator: row.original.creatorId }), "host-instance-log")}
        </div>
      ),
    },
    {
      accessorKey: "sightingCount",
      size: 120,
      meta: { label: () => t("view.tools.people_patterns.sightings") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.sightings")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.sightingCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "uniqueWorldCount",
      size: 110,
      meta: { label: () => t("view.tools.people_patterns.worlds") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.worlds")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.uniqueWorldCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "friendSightingCount",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.with_friends") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.with_friends")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.friendSightingCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "lastWorldName",
      size: 190,
      minSize: 120,
      meta: { label: () => t("view.tools.people_patterns.last_world") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.last_world")),
      cell: ({ row }) => worldTextCell(row.original.lastWorldName, row.original.lastWorldId),
    },
    {
      accessorKey: "lastSeen",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.last_seen") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.last_seen")),
      cell: ({ row }) => dateCell(row.original.lastSeen, ""),
    },
  ];
}

function createSpottedColumns({ onOpenUser, onOpenInstanceLog }: SpottedColumnsOptions): VrcxColumn<SpottedPerson>[] {
  return [
    spacer<SpottedPerson>(),
    {
      accessorKey: "displayName",
      size: 220,
      minSize: 130,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.name") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.name")),
      cell: ({ row }) => (
        <div class="flex min-w-0 items-center pl-2">
          {personButton(row.original.userId, row.original.displayName, onOpenUser)}
          {row.original.isFriend ? (
            <Badge variant="secondary" class="ml-1.5 shrink-0 px-1.5 py-0 text-[10px] leading-4" data-testid="spotted-friend">
              {t("view.tools.people_patterns.friend")}
            </Badge>
          ) : null}
          {instanceLogButton(() => onOpenInstanceLog({ participant: row.original.userId }), "spotted-instance-log")}
        </div>
      ),
    },
    {
      accessorKey: "sightingCount",
      size: 120,
      meta: { label: () => t("view.tools.people_patterns.sightings") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.sightings")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.sightingCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "uniqueWorldCount",
      size: 110,
      meta: { label: () => t("view.tools.people_patterns.worlds") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.worlds")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.uniqueWorldCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "uniqueHostCount",
      size: 110,
      meta: { label: () => t("view.tools.people_patterns.hosts") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.hosts")),
      cell: ({ row }) => <span class="pl-2 tabular-nums">{row.original.uniqueHostCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "lastWorldName",
      size: 190,
      minSize: 120,
      meta: { label: () => t("view.tools.people_patterns.last_world") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.last_world")),
      cell: ({ row }) => worldTextCell(row.original.lastWorldName, row.original.lastWorldId),
    },
    {
      accessorKey: "lastSeen",
      size: 130,
      meta: { label: () => t("view.tools.people_patterns.last_seen") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.last_seen")),
      cell: ({ row }) => dateCell(row.original.lastSeen, ""),
    },
  ];
}

export {
  createGatheringColumns,
  createHostColumns,
  createOverlapColumns,
  createRepeatColumns,
  createSpottedColumns,
  createVoteKickColumns,
  personButton,
  spacer,
};
