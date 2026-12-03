import { ListFilter } from "lucide-vue-next";

import Location from "../../components/Location.vue";
import { i18n } from "../../plugins/i18n";
import type { SightingRow } from "../../shared/utils/instance-sightings";
import type { VrcxColumn } from "../FriendList/vrcx-column";
import { personButton, spacer } from "../Tools/people-patterns-columns.tsx";
import { dateCell, sortButton } from "../Tools/table-cells.tsx";

const { t } = i18n.global;

const MAX_NAMES_SHOWN = 6;

type SightingColumnsOptions = {
  onOpenUser: (userId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onLookUp: (displayName: string) => void;
  onFilterCreator: (creator: string) => void;
};

function creatorLabel(row: SightingRow, { onOpenUser, onOpenGroup }: SightingColumnsOptions) {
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

function creatorCell(row: SightingRow, options: SightingColumnsOptions) {
  const filterValue = row.creatorId || row.creatorName;
  if (!filterValue) {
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
        onClick={() => options.onFilterCreator(filterValue)}
      >
        <ListFilter class="size-3.5" />
      </button>
    </>
  );
}

function createSightingColumns(options: SightingColumnsOptions): VrcxColumn<SightingRow>[] {
  const { onLookUp, onOpenUser } = options;
  return [
    spacer<SightingRow>(),
    {
      accessorKey: "at",
      size: 120,
      meta: { label: () => t("view.tools.people_patterns.when") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.when")),
      cell: ({ row }) => dateCell(row.original.at, ""),
    },
    {
      accessorKey: "worldName",
      size: 170,
      minSize: 120,
      meta: { label: () => t("view.tools.people_patterns.world") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.world")),
      cell: ({ row }) => (
        <div class="w-full min-w-0 truncate pl-2" data-testid="sighting-world">
          <Location location={row.original.location} hint={row.original.worldName} enableContextMenu />
        </div>
      ),
    },
    {
      accessorKey: "creatorName",
      size: 140,
      minSize: 100,
      meta: { label: () => t("view.tools.people_patterns.created_by") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.created_by")),
      cell: ({ row }) => (
        <div class="flex min-w-0 items-center pl-2" data-testid="sighting-creator">
          {creatorCell(row.original, options)}
        </div>
      ),
    },
    {
      accessorKey: "userCount",
      size: 100,
      meta: { label: () => t("view.tools.people_patterns.in_instance") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.in_instance")),
      cell: ({ row }) => (
        <span class="pl-2 tabular-nums">{row.original.capacity > 0 ? `${row.original.userCount}/${row.original.capacity}` : row.original.userCount}</span>
      ),
    },
    {
      accessorKey: "source",
      size: 120,
      minSize: 120,
      meta: { label: () => t("view.tools.instance_log.source") },
      header: ({ column }) => sortButton(column, t("view.tools.instance_log.source")),
      cell: ({ row }) =>
        row.original.source ? (
          <span class="truncate pl-2 text-xs text-muted-foreground" data-testid="sighting-source">
            {t(`view.tools.instance_log.source_${row.original.source}`)}
          </span>
        ) : null,
    },
    {
      accessorKey: "peopleCount",
      size: 190,
      minSize: 120,
      meta: { stretch: true, label: () => t("view.tools.people_patterns.people") },
      header: ({ column }) => sortButton(column, t("view.tools.people_patterns.people")),
      cell: ({ row }) => {
        const { people } = row.original;
        const extra = Math.max(0, people.length - MAX_NAMES_SHOWN) + row.original.unnamedCount;
        return (
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pl-2" data-testid="sighting-people">
            {people.slice(0, MAX_NAMES_SHOWN).map((person) => (
              <span key={person.userId || person.displayName} class="flex max-w-40 min-w-0 items-center gap-1">
                {person.userId ? personButton(person.userId, person.displayName, onOpenUser) : personButton(person.displayName, person.displayName, onLookUp)}
                {person.isFriend ? (
                  <span class="shrink-0" data-testid="sighting-friend">
                    💚
                  </span>
                ) : null}
              </span>
            ))}
            {extra > 0 ? (
              <span
                class="shrink-0 text-xs text-muted-foreground tabular-nums"
                title={people.map((person) => person.displayName).join(", ")}
                data-testid="sighting-extra"
              >
                +{extra}
              </span>
            ) : null}
          </div>
        );
      },
    },
  ];
}

export { createSightingColumns };
