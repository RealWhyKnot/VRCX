import { ArrowUpDown } from "lucide-vue-next";

import Button from "../../components/ui/button/Button.vue";
import TooltipWrapper from "../../components/ui/tooltip/TooltipWrapper.vue";
import { formatDateFilter } from "../../coordinators/date-coordinator";

type SortableColumn = {
  toggleSorting: (isDescending?: boolean) => void;
  getIsSorted: () => false | "asc" | "desc";
};

function sortButton(column: SortableColumn, label: string) {
  return (
    <Button variant="ghost" size="sm" class="gap-1 has-[>svg]:pl-2 has-[>svg]:pr-1.5" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
      {label}
      <ArrowUpDown class="size-3.5" />
    </Button>
  );
}

function dateCell(value: string, emptyLabel: string) {
  if (!value) {
    return <span class="pl-2 text-muted-foreground">{emptyLabel}</span>;
  }
  return (
    <TooltipWrapper side="right" content={formatDateFilter(value, "long")}>
      <span class="pl-2 tabular-nums">{formatDateFilter(value, "short")}</span>
    </TooltipWrapper>
  );
}

function countCell(count: number, detail: string, secondary = "") {
  const value = (
    <span class="inline-flex max-w-full min-w-0 items-baseline gap-1 pl-2 tabular-nums">
      <span class="shrink-0">{count.toLocaleString()}</span>
      {secondary ? <span class="truncate text-xs text-muted-foreground">· {secondary}</span> : null}
    </span>
  );
  if (!detail) {
    return value;
  }
  return (
    <TooltipWrapper side="right" content={detail}>
      {value}
    </TooltipWrapper>
  );
}

export { countCell, dateCell, sortButton };
