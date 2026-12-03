import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("vue-sonner", () => ({
  toast: { info: vi.fn(), success: vi.fn(), dismiss: vi.fn() },
}));

vi.mock("../../src/api/instance", () => ({
  instanceRequest: { getInstance: vi.fn() },
}));

import { createInstanceQueue } from "../../src/stores/instance-queue";
import type { CreateInstanceQueueDeps } from "../../src/stores/instance-queue";

const DEP_KEYS = [
  "notificationStore",
  "uiStore",
  "sharedFeedStore",
  "cachedGroupOf",
  "queuedInstances",
  "t",
] as const satisfies readonly (keyof CreateInstanceQueueDeps)[];

function isQueueDeps(value: object): value is CreateInstanceQueueDeps {
  return DEP_KEYS.every((key) => key in value);
}

function makeQueue() {
  const notificationRows: unknown[] = [];
  const queueNotificationNoty = vi.fn();
  const addEntry = vi.fn().mockResolvedValue(undefined);
  const notifyMenu = vi.fn();
  const deps = {
    notificationStore: {
      notificationTable: { filters: [{ value: [] }], data: notificationRows },
      queueNotificationNoty,
    },
    uiStore: { notifyMenu },
    sharedFeedStore: { addEntry },
    cachedGroupOf: vi.fn(() => undefined),
    queuedInstances: new Map(),
    t: vi.fn((key: string) => key),
  };
  if (!isQueueDeps(deps)) {
    throw new Error("invalid deps");
  }
  return { queue: createInstanceQueue(deps), notificationRows, queueNotificationNoty, addEntry, notifyMenu };
}

describe("instanceQueueReady", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("queues a group.queueReady notification and shared feed entry", () => {
    const { queue, notificationRows, queueNotificationNoty, addEntry, notifyMenu } = makeQueue();

    queue.instanceQueueReady("wrld_abc:123");

    expect(notificationRows).toHaveLength(1);
    expect(queueNotificationNoty).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "group.queueReady",
        location: "wrld_abc:123",
      })
    );
    expect(addEntry).toHaveBeenCalledOnce();
    expect(notifyMenu).toHaveBeenCalledWith("notification");
  });
});
