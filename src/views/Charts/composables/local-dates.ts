import dayjs from "dayjs";

function toTime(timestamp: string): number {
  return timestamp.endsWith("Z") ? Date.parse(timestamp) : dayjs.utc(timestamp).valueOf();
}

export function toLocalDates(timestamps: Iterable<string | null>): Set<string> {
  const dates = new Set<string>();
  let dayStart = 0;
  let dayEnd = 0;
  for (const timestamp of timestamps) {
    const time = timestamp ? toTime(timestamp) : Number.NaN;
    if (Number.isNaN(time) || (time >= dayStart && time < dayEnd)) {
      continue;
    }
    const date = new Date(time);
    dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    dates.add(dayjs(date).format("YYYY-MM-DD"));
  }
  return dates;
}
