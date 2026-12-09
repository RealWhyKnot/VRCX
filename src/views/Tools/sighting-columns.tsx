import { ArrowUpDown, Info, ListFilter, UserCheck } from "lucide-vue-next";

import Location from "../../components/Location.vue";
import Button from "../../components/ui/button/Button.vue";
import Popover from "../../components/ui/popover/Popover.vue";
import PopoverContent from "../../components/ui/popover/PopoverContent.vue";
import PopoverTrigger from "../../components/ui/popover/PopoverTrigger.vue";
import TooltipWrapper from "../../components/ui/tooltip/TooltipWrapper.vue";
import { formatDateFilter } from "../../coordinators/date-coordinator";
import { i18n } from "../../plugins/i18n";
import type { SightingPersonRef, SightingRow } from "../../shared/utils/instance-sightings";
import type { VrcxColumn } from "../FriendList/vrcx-column";
import { spacer } from "./people-patterns-columns.tsx";
import { containsText, highlightParts, isPersonMatch, sortPeopleForMatch, type SightingMatch } from "./sighting-match";

const { t } = i18n.global;

const MAX_CHIPS = 4;

type CreatorFilterTarget = {
  id: string;
  name: string;
};

type SightingColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onLookUp: (displayName: string) => void;
  onFilterCreator: (creator: CreatorFilterTarget) => void;
  onOpenInfo: (location: string) => void;
  getMatch: () => SightingMatch;
};

type SortableColumn = {
  toggleSorting: (isDescending?: boolean) => void;
  getIsSorted: () => false | "asc" | "desc";
};

function sortHeader(column: SortableColumn, label: string) {
  return (
    <Button variant="ghost" size="sm" class="gap-1 has-[>svg]:pr-1.5 has-[>svg]:pl-0" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
      {label}
      <ArrowUpDown class="size-3.5" />
    </Button>
  );
}

function highlighted(text: string, needle: string) {
  return highlightParts(text, needle).map((part, index) =>
    part.isMatch ? (
      <mark key={index} class="rounded-[2px] bg-primary/25 text-inherit" data-testid="sighting-mark">
        {part.text}
      </mark>
    ) : (
      part.text
    )
  );
}

function openPerson(person: SightingPersonRef, options: SightingColumnsOptions) {
  if (person.userId) {
    options.onOpenUser(person.userId);
  } else {
    options.onLookUp(person.displayName);
  }
}

function friendMark() {
  return <UserCheck class="size-3 shrink-0 text-(--status-friend)" aria-label={t("view.tools.people_patterns.friend")} data-testid="sighting-friend" />;
}

function personChip(person: SightingPersonRef, isMatch: boolean, options: SightingColumnsOptions) {
  return (
    <button
      key={person.userId || person.displayName}
      type="button"
      class={[
        "inline-flex h-5 max-w-36 min-w-10 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isMatch ? "shrink-0 bg-primary/10 ring-1 ring-primary/40 ring-inset" : "shrink bg-muted hover:bg-accent",
      ]}
      title={person.displayName}
      data-testid="sighting-person"
      data-match={isMatch ? "true" : undefined}
      onClick={() => openPerson(person, options)}
    >
      <span class="min-w-0 truncate">{person.displayName}</span>
      {person.isFriend ? friendMark() : null}
    </button>
  );
}

function matchNeedle(match: SightingMatch): string {
  const person = match.person.trim();
  return match.query.trim() || (person.startsWith("usr_") ? "" : person);
}

function peopleList(row: SightingRow, people: readonly SightingPersonRef[], match: SightingMatch, extra: number, options: SightingColumnsOptions) {
  const needle = matchNeedle(match);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          class="h-5 shrink-0 cursor-pointer rounded-md px-1 text-xs text-muted-foreground tabular-nums outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t("view.tools.instance_log.all_people")}
          data-testid="sighting-extra"
        >
          +{extra}
        </button>
      </PopoverTrigger>
      <PopoverContent class="w-64 p-1" align="end">
        <div class="px-2 py-1.5 text-xs font-medium text-muted-foreground tabular-nums">
          {t("view.tools.people_patterns.people")} · {row.peopleCount}
        </div>
        <div class="max-h-72 overflow-y-auto" data-testid="sighting-people-list">
          {people.map((person) => (
            <button
              key={person.userId || person.displayName}
              type="button"
              class={[
                "flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-sm px-2 py-1 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                isPersonMatch(person, match) && "bg-primary/10",
              ]}
              title={person.displayName}
              data-testid="sighting-list-person"
              data-match={isPersonMatch(person, match) ? "true" : undefined}
              onClick={() => openPerson(person, options)}
            >
              <span class="min-w-0 truncate">{highlighted(person.displayName, needle)}</span>
              {person.isFriend ? friendMark() : null}
            </button>
          ))}
        </div>
        {row.unnamedCount > 0 ? (
          <div class="px-2 py-1 text-xs text-muted-foreground" data-testid="sighting-unnamed">
            {t("view.tools.instance_log.unnamed", { count: row.unnamedCount })}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function peopleCell(row: SightingRow, options: SightingColumnsOptions) {
  const match = options.getMatch();
  const people = sortPeopleForMatch(row.people, match);
  const shown = people.slice(0, MAX_CHIPS);
  const extra = people.length - shown.length + row.unnamedCount;
  return (
    <div class="flex min-w-0 items-center gap-1" data-testid="sighting-people">
      <div class="flex min-w-0 items-center gap-1 overflow-hidden">{shown.map((person) => personChip(person, isPersonMatch(person, match), options))}</div>
      {extra > 0 ? peopleList(row, people, match, extra, options) : null}
    </div>
  );
}

function creatorLabel(row: SightingRow, options: SightingColumnsOptions) {
  const label = row.creatorName || row.creatorId;
  const isGroup = row.creatorId.startsWith("grp_");
  const content = highlighted(label, options.getMatch().query);
  if (row.creatorId.startsWith("usr_") || isGroup) {
    return (
      <button
        type="button"
        class="max-w-full min-w-0 cursor-pointer truncate rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        title={label}
        data-testid="sighting-host"
        onClick={() => (isGroup ? options.onOpenGroup(row.creatorId) : options.onOpenUser(row.creatorId))}
      >
        {content}
      </button>
    );
  }
  return (
    <span class="min-w-0 truncate" title={label} data-testid="sighting-host">
      {content}
    </span>
  );
}

function creatorCell(row: SightingRow, options: SightingColumnsOptions) {
  if (!row.creatorId && !row.creatorName) {
    return null;
  }
  const label = t("view.tools.instance_log.filter_creator");
  return (
    <>
      {creatorLabel(row, options)}
      <button
        type="button"
        class="ml-1 inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        title={label}
        aria-label={label}
        data-testid="sighting-filter-creator"
        onClick={() => options.onFilterCreator({ id: row.creatorId, name: row.creatorName })}
      >
        <ListFilter class="size-3.5" />
      </button>
    </>
  );
}

function worldCell(row: SightingRow, options: SightingColumnsOptions) {
  const isMatch = containsText(row.worldName, options.getMatch().query);
  return (
    <div
      class={["w-full min-w-0 truncate", isMatch && "rounded-sm bg-primary/10 px-1 ring-1 ring-primary/40 ring-inset"]}
      data-testid="sighting-world"
      data-match={isMatch ? "true" : undefined}
    >
      <Location location={row.location} hint={row.worldName} enableContextMenu />
    </div>
  );
}

function createSightingColumns(options: SightingColumnsOptions): VrcxColumn<SightingRow>[] {
  return [
    spacer<SightingRow>(),
    {
      accessorKey: "at",
      size: 140,
      minSize: 140,
      meta: { label: () => t("view.tools.people_patterns.when") },
      header: ({ column }) => sortHeader(column, t("view.tools.people_patterns.when")),
      cell: ({ row }) => (
        <TooltipWrapper side="right" content={formatDateFilter(row.original.at, "long")}>
          <span class="whitespace-nowrap tabular-nums" data-testid="sighting-when">
            {formatDateFilter(row.original.at, "short")}
          </span>
        </TooltipWrapper>
      ),
    },
    {
      accessorKey: "worldName",
      size: 132,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.world") },
      header: ({ column }) => sortHeader(column, t("view.tools.people_patterns.world")),
      cell: ({ row }) => worldCell(row.original, options),
    },
    {
      accessorKey: "creatorName",
      size: 108,
      minSize: 90,
      meta: { label: () => t("view.tools.instance_log.host") },
      header: ({ column }) => sortHeader(column, t("view.tools.instance_log.host")),
      cell: ({ row }) => (
        <div class="flex min-w-0 items-center" data-testid="sighting-creator">
          {creatorCell(row.original, options)}
        </div>
      ),
    },
    {
      accessorKey: "userCount",
      size: 90,
      minSize: 88,
      meta: { label: () => t("view.tools.people_patterns.in_instance") },
      header: ({ column }) => sortHeader(column, t("view.tools.people_patterns.in_instance")),
      cell: ({ row }) => (
        <span class="tabular-nums" data-testid="sighting-players">
          {row.original.capacity > 0 ? `${row.original.userCount}/${row.original.capacity}` : row.original.userCount}
        </span>
      ),
    },
    {
      accessorKey: "peopleCount",
      size: 132,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.people") },
      header: ({ column }) => sortHeader(column, t("view.tools.people_patterns.people")),
      cell: ({ row }) => peopleCell(row.original, options),
    },
    {
      accessorKey: "source",
      size: 88,
      minSize: 84,
      meta: { label: () => t("view.tools.instance_log.source") },
      header: ({ column }) => sortHeader(column, t("view.tools.instance_log.source")),
      cell: ({ row }) =>
        row.original.source ? (
          <span class="inline-flex h-5 max-w-full items-center truncate rounded-md bg-muted px-1.5 text-xs text-muted-foreground" data-testid="sighting-source">
            {t(`view.tools.instance_log.source_${row.original.source}`)}
          </span>
        ) : null,
    },
    {
      id: "action",
      size: 40,
      minSize: 40,
      maxSize: 48,
      enableSorting: false,
      meta: { label: () => t("table.gameLog.action") },
      header: () => null,
      cell: ({ row }) =>
        row.original.location ? (
          <TooltipWrapper side="left" content={t("dialog.previous_instances.info")}>
            <Button
              variant="ghost"
              size="icon-sm"
              class="rounded-full"
              aria-label={t("dialog.previous_instances.info")}
              data-testid="sighting-info"
              onClick={() => options.onOpenInfo(row.original.location)}
            >
              <Info />
            </Button>
          </TooltipWrapper>
        ) : null,
    },
  ];
}

export { createSightingColumns };
export type { CreatorFilterTarget };
