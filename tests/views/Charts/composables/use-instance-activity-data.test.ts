import { beforeAll, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

import type { InstanceActivityRow } from "../../../../src/views/Charts/activity-types";

type ActivityResult = { currentUserData: InstanceActivityRow[]; detailData: Map<string, InstanceActivityRow[]> };

const getInstanceActivity = vi.hoisted(() => vi.fn<(start: string, end: string) => Promise<ActivityResult>>());

vi.mock("../../../../src/services/database", () => ({
  database: { getInstanceActivity },
}));

vi.mock("../../../../src/shared/utils/world", () => ({
  getWorldName: () => Promise.resolve(""),
}));

import { useInstanceActivityData } from "../../../../src/views/Charts/composables/use-instance-activity-data";

beforeAll(() => {
  dayjs.extend(utc);
  dayjs.extend(timezone);
  dayjs.tz.setDefault("UTC");
});

function row(location: string): InstanceActivityRow {
  return { id: 1, created_at: "2026-11-20T10:00:00.000Z", type: "OnPlayerLeft", display_name: "Me", location, user_id: "usr_me", time: 1000 };
}

describe("useInstanceActivityData", () => {
  it("keeps the newest date when an older request resolves last", async () => {
    const older = Promise.withResolvers<ActivityResult>();
    const newer = Promise.withResolvers<ActivityResult>();
    getInstanceActivity.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const data = useInstanceActivityData();
    const deps = [ref({ id: "usr_me" }), ref(new Map<string, unknown>()), ref(new Set<string>())] as const;

    const first = data.getActivityData(ref(new Date("2026-11-19")), ...deps);
    const second = data.getActivityData(ref(new Date("2026-11-20")), ...deps);
    newer.resolve({ currentUserData: [row("wrld_new:1")], detailData: new Map() });
    await second;
    older.resolve({ currentUserData: [row("wrld_old:1")], detailData: new Map() });
    await first;

    expect(data.activityData.value.map((entry) => entry.location)).toEqual(["wrld_new:1"]);
  });
});
