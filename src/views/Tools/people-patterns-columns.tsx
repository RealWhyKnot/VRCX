import type { RowData } from "@tanstack/vue-table";
import { History, UserCheck } from "lucide-vue-next";
import type { VNodeChild } from "vue";

import Button from "../../components/ui/button/Button.vue";
import TooltipWrapper from "../../components/ui/tooltip/TooltipWrapper.vue";
import Location from "../../components/Location.vue";
import { i18n } from "../../plugins/i18n";
import { timeToText } from "../../shared/utils/base/format";
import type { Gathering, OnlineOverlap, RepeatEncounter, SpottedPerson, TopInstanceHost, VoteKick } from "../../shared/utils/people-patterns";
import type { VrcxColumn } from "../FriendList/vrcx-column";
import { dateCell, sortButton } from "./table-cells.tsx";

const { t } = i18n.global;

const MAX_NAMES_SHOWN = 6;

type PeopleRow =
  | { kind: "repeat"; item: RepeatEncounter }
  | { kind: "gatherings"; item: Gathering }
  | { kind: "overlap"; item: OnlineOverlap }
  | { kind: "votekicks"; item: VoteKick }
  | { kind: "hosts"; item: TopInstanceHost }
  | { kind: "spotted"; item: SpottedPerson };

type SightingsQuery = { creator: string; creatorName: string } | { participant: string; participantName: string };

type PeopleColumnsOptions = {
  onOpenUser: (userId: string) => void;
};

type VoteKickColumnsOptions = {
  onLookUp: (displayName: string) => void;
};

type HostColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onOpenWorld: (worldId: string) => void;
  onOpenInstanceLog: (query: SightingsQuery) => void;
};

type SpottedColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenWorld: (worldId: string) => void;
  onOpenInstanceLog: (query: SightingsQuery) => void;
};

type PatternColumnConfig<TRow> = {
  id: string;
  size: number;
  minSize?: number;
  maxSize?: number;
  label: () => string;
  isStretch?: boolean;
  getValue: (item: TRow) => string | number;
  render: (item: TRow) => VNodeChild;
};

function repeatItem(row: PeopleRow): RepeatEncounter | null {
  return row.kind === "repeat" ? row.item : null;
}

function gatheringItem(row: PeopleRow): Gathering | null {
  return row.kind === "gatherings" ? row.item : null;
}

function overlapItem(row: PeopleRow): OnlineOverlap | null {
  return row.kind === "overlap" ? row.item : null;
}

function voteKickItem(row: PeopleRow): VoteKick | null {
  return row.kind === "votekicks" ? row.item : null;
}

function hostItem(row: PeopleRow): TopInstanceHost | null {
  return row.kind === "hosts" ? row.item : null;
}

function spottedItem(row: PeopleRow): SpottedPerson | null {
  return row.kind === "spotted" ? row.item : null;
}

function patternColumn<TRow>(pick: (row: PeopleRow) => TRow | null, config: PatternColumnConfig<TRow>): VrcxColumn<PeopleRow> {
  return {
    id: config.id,
    accessorFn: (row) => {
      const item = pick(row);
      return item ? config.getValue(item) : null;
    },
    size: config.size,
    ...(config.minSize === undefined ? {} : { minSize: config.minSize }),
    ...(config.maxSize === undefined ? {} : { maxSize: config.maxSize }),
    meta: config.isStretch ? { stretch: true, label: config.label } : { label: config.label },
    header: ({ column }) => sortButton(column, config.label()),
    cell: ({ row }) => {
      const item = pick(row.original);
      return item ? config.render(item) : null;
    },
  };
}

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

function nameButton(label: string, onClick: () => void, testId = "person-name") {
  return (
    <button
      type="button"
      class="min-w-0 max-w-full cursor-pointer truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      title={label}
      data-testid={testId}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function personButton(id: string, displayName: string, onOpenUser: (userId: string) => void) {
  return nameButton(displayName, () => onOpenUser(id));
}

function durationCell(milliseconds: number) {
  return <span class="pl-2 tabular-nums">{timeToText(milliseconds)}</span>;
}

function shareCell(percent: number) {
  return <span class="pl-2 tabular-nums">{percent}%</span>;
}

function worldCell(worldName: string, worldId: string, location: string, onOpenWorld: (worldId: string) => void) {
  const fullLocation = location || (worldId.includes(":") ? worldId : "");
  if (fullLocation) {
    return (
      <div class="w-full min-w-0 truncate pl-2" data-testid="pattern-world">
        <Location location={fullLocation} hint={worldName} enableContextMenu />
      </div>
    );
  }
  const label = worldName || worldId || t("view.tools.people_patterns.unknown_world");
  if (worldId) {
    return (
      <div class="flex min-w-0 pl-2" data-testid="pattern-world">
        {nameButton(label, () => onOpenWorld(worldId), "world-name")}
      </div>
    );
  }
  return (
    <span class="block min-w-0 truncate pl-2" title={label}>
      {label}
    </span>
  );
}

function instanceLogButton(onClick: () => void, testId: string) {
  const label = t("view.tools.people_patterns.open_instance_log");
  return (
    <TooltipWrapper side="top" content={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        class="ml-1 size-6 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
        aria-label={label}
        data-testid={testId}
        onClick={onClick}
      >
        <History class="size-3.5" />
      </Button>
    </TooltipWrapper>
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

function createRepeatColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(repeatItem, {
      id: "displayName",
      size: 200,
      minSize: 120,
      isStretch: true,
      label: () => t("view.tools.people_patterns.name"),
      getValue: (item) => item.displayName,
      render: (item) => <div class="flex min-w-0 pl-2">{personButton(item.id, item.displayName, onOpenUser)}</div>,
    }),
    patternColumn(repeatItem, {
      id: "placeCount",
      size: 130,
      label: () => t("view.tools.people_patterns.instances"),
      getValue: (item) => item.placeCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.placeCount.toLocaleString()}</span>,
    }),
    patternColumn(repeatItem, {
      id: "timeTogether",
      size: 155,
      label: () => t("view.tools.people_patterns.time_together"),
      getValue: (item) => item.timeTogether,
      render: (item) => durationCell(item.timeTogether),
    }),
    patternColumn(repeatItem, {
      id: "lastSeenAt",
      size: 130,
      label: () => t("view.tools.people_patterns.last_seen"),
      getValue: (item) => item.lastSeenAt,
      render: (item) => dateCell(item.lastSeenAt, ""),
    }),
  ];
}

function createGatheringColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(gatheringItem, {
      id: "startedAt",
      size: 120,
      label: () => t("view.tools.people_patterns.when"),
      getValue: (item) => item.startedAt,
      render: (item) => dateCell(item.startedAt, ""),
    }),
    patternColumn(gatheringItem, {
      id: "worldName",
      size: 190,
      minSize: 120,
      label: () => t("view.tools.people_patterns.world"),
      getValue: (item) => item.worldName,
      render: (item) => (
        <div class="w-full min-w-0 truncate pl-2" data-testid="gathering-world">
          <Location location={item.id} hint={item.worldName} grouphint={item.groupName} enableContextMenu />
        </div>
      ),
    }),
    patternColumn(gatheringItem, {
      id: "peopleCount",
      size: 240,
      minSize: 150,
      isStretch: true,
      label: () => t("view.tools.people_patterns.friends"),
      getValue: (item) => item.peopleCount,
      render: (item) => (
        <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pl-2" data-testid="gathering-people">
          {item.people.slice(0, MAX_NAMES_SHOWN).map((person) => (
            <span key={person.id} class="flex max-w-40 min-w-0">
              {personButton(person.id, person.displayName, onOpenUser)}
            </span>
          ))}
          {item.peopleCount > MAX_NAMES_SHOWN ? (
            <span class="shrink-0 text-xs text-muted-foreground tabular-nums" title={item.names}>
              +{item.peopleCount - MAX_NAMES_SHOWN}
            </span>
          ) : null}
        </div>
      ),
    }),
    patternColumn(gatheringItem, {
      id: "timeTogether",
      size: 155,
      label: () => t("view.tools.people_patterns.time_together"),
      getValue: (item) => item.timeTogether,
      render: (item) => durationCell(item.timeTogether),
    }),
  ];
}

function createOverlapColumns({ onOpenUser }: PeopleColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(overlapItem, {
      id: "displayName",
      size: 200,
      minSize: 120,
      isStretch: true,
      label: () => t("view.tools.people_patterns.friend"),
      getValue: (item) => item.displayName,
      render: (item) => <div class="flex min-w-0 pl-2">{personButton(item.id, item.displayName, onOpenUser)}</div>,
    }),
    patternColumn(overlapItem, {
      id: "timeTogether",
      size: 165,
      label: () => t("view.tools.people_patterns.online_together"),
      getValue: (item) => item.timeTogether,
      render: (item) => durationCell(item.timeTogether),
    }),
    patternColumn(overlapItem, {
      id: "theirShare",
      size: 145,
      label: () => t("view.tools.people_patterns.their_share"),
      getValue: (item) => item.theirShare,
      render: (item) => shareCell(item.theirShare),
    }),
    patternColumn(overlapItem, {
      id: "myShare",
      size: 145,
      label: () => t("view.tools.people_patterns.my_share"),
      getValue: (item) => item.myShare,
      render: (item) => shareCell(item.myShare),
    }),
  ];
}

function createVoteKickColumns({ onLookUp }: VoteKickColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(voteKickItem, {
      id: "at",
      size: 120,
      label: () => t("view.tools.people_patterns.when"),
      getValue: (item) => item.at,
      render: (item) => dateCell(item.at, ""),
    }),
    patternColumn(voteKickItem, {
      id: "displayName",
      size: 200,
      minSize: 120,
      isStretch: true,
      label: () => t("view.tools.people_patterns.who"),
      getValue: (item) => item.displayName,
      render: (item) => <div class="flex min-w-0 pl-2">{item.displayName ? nameButton(item.displayName, () => onLookUp(item.displayName)) : null}</div>,
    }),
    patternColumn(voteKickItem, {
      id: "outcome",
      size: 145,
      label: () => t("view.tools.people_patterns.result"),
      getValue: (item) => item.outcome,
      render: (item) => (
        <span class="pl-2" data-testid="vote-outcome">
          {t(`view.tools.people_patterns.outcome_${item.outcome}`)}
        </span>
      ),
    }),
    patternColumn(voteKickItem, {
      id: "worldName",
      size: 215,
      minSize: 120,
      label: () => t("view.tools.people_patterns.world"),
      getValue: (item) => item.worldName,
      render: (item) => {
        const label = item.worldName || t("view.tools.people_patterns.unknown_world");
        return (
          <span class="block min-w-0 truncate pl-2" title={label}>
            {label}
          </span>
        );
      },
    }),
  ];
}

function createHostColumns(options: HostColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(hostItem, {
      id: "creatorName",
      size: 124,
      minSize: 100,
      isStretch: true,
      label: () => t("view.tools.people_patterns.host"),
      getValue: (item) => item.creatorName,
      render: (item) => (
        <div class="flex min-w-0 items-center pl-2">
          {hostButton(item, options)}
          {instanceLogButton(() => options.onOpenInstanceLog({ creator: item.creatorId, creatorName: item.creatorName }), "host-instance-log")}
        </div>
      ),
    }),
    patternColumn(hostItem, {
      id: "sightingCount",
      size: 114,
      label: () => t("view.tools.people_patterns.sightings"),
      getValue: (item) => item.sightingCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.sightingCount.toLocaleString()}</span>,
    }),
    patternColumn(hostItem, {
      id: "uniqueWorldCount",
      size: 98,
      label: () => t("view.tools.people_patterns.worlds"),
      getValue: (item) => item.uniqueWorldCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.uniqueWorldCount.toLocaleString()}</span>,
    }),
    patternColumn(hostItem, {
      id: "friendSightingCount",
      size: 145,
      label: () => t("view.tools.people_patterns.with_friends"),
      getValue: (item) => item.friendSightingCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.friendSightingCount.toLocaleString()}</span>,
    }),
    patternColumn(hostItem, {
      id: "lastWorldName",
      size: 125,
      minSize: 110,
      label: () => t("view.tools.people_patterns.last_world"),
      getValue: (item) => item.lastWorldName,
      render: (item) => worldCell(item.lastWorldName, item.lastWorldId, "", options.onOpenWorld),
    }),
    patternColumn(hostItem, {
      id: "lastSeen",
      size: 118,
      label: () => t("view.tools.people_patterns.last_seen"),
      getValue: (item) => item.lastSeen,
      render: (item) => dateCell(item.lastSeen, ""),
    }),
  ];
}

function createSpottedColumns({ onOpenUser, onOpenWorld, onOpenInstanceLog }: SpottedColumnsOptions): VrcxColumn<PeopleRow>[] {
  return [
    spacer<PeopleRow>(),
    patternColumn(spottedItem, {
      id: "displayName",
      size: 145,
      minSize: 110,
      isStretch: true,
      label: () => t("view.tools.people_patterns.name"),
      getValue: (item) => item.displayName,
      render: (item) => (
        <div class="flex min-w-0 items-center pl-2">
          {personButton(item.userId, item.displayName, onOpenUser)}
          {item.isFriend ? (
            <TooltipWrapper side="top" content={t("view.tools.people_patterns.friend")}>
              <span class="ml-1.5 inline-flex shrink-0 items-center" aria-label={t("view.tools.people_patterns.friend")} data-testid="spotted-friend">
                <UserCheck class="size-3.5 shrink-0 text-(--status-friend)" />
              </span>
            </TooltipWrapper>
          ) : null}
          {instanceLogButton(() => onOpenInstanceLog({ participant: item.userId, participantName: item.displayName }), "spotted-instance-log")}
        </div>
      ),
    }),
    patternColumn(spottedItem, {
      id: "sightingCount",
      size: 114,
      label: () => t("view.tools.people_patterns.sightings"),
      getValue: (item) => item.sightingCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.sightingCount.toLocaleString()}</span>,
    }),
    patternColumn(spottedItem, {
      id: "uniqueWorldCount",
      size: 98,
      label: () => t("view.tools.people_patterns.worlds"),
      getValue: (item) => item.uniqueWorldCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.uniqueWorldCount.toLocaleString()}</span>,
    }),
    patternColumn(spottedItem, {
      id: "uniqueHostCount",
      size: 96,
      label: () => t("view.tools.people_patterns.hosts"),
      getValue: (item) => item.uniqueHostCount,
      render: (item) => <span class="pl-2 tabular-nums">{item.uniqueHostCount.toLocaleString()}</span>,
    }),
    patternColumn(spottedItem, {
      id: "lastWorldName",
      size: 145,
      minSize: 110,
      label: () => t("view.tools.people_patterns.last_world"),
      getValue: (item) => item.lastWorldName,
      render: (item) => worldCell(item.lastWorldName, item.lastWorldId, "", onOpenWorld),
    }),
    patternColumn(spottedItem, {
      id: "lastSeen",
      size: 118,
      label: () => t("view.tools.people_patterns.last_seen"),
      getValue: (item) => item.lastSeen,
      render: (item) => dateCell(item.lastSeen, ""),
    }),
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
export type { PeopleRow, SightingsQuery };
