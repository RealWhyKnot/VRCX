import { afterEach, describe, expect, test, vi } from "vitest";
import { BUDGETS } from "../../build-scripts/page-check/budgets.ts";
import { createRunner, remountCycles } from "../../build-scripts/page-check/run.ts";

vi.mock("../../build-scripts/page-check/browser.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../build-scripts/page-check/browser.ts")>()),
  openSession: () =>
    Promise.resolve({
      page: {
        evaluate: (predicate: (arg: unknown) => unknown, arg: unknown) => Promise.resolve(predicate(arg)),
        locator: () => ({ count: () => Promise.resolve(document.querySelectorAll("tr:has(td + td)").length) }),
        waitForFunction: (predicate: (arg: unknown) => boolean, arg: unknown) =>
          predicate(arg) ? Promise.resolve({ dispose: () => Promise.resolve() }) : new Promise(() => undefined),
      },
    }),
}));

vi.mock(import("../../build-scripts/page-check/measure.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  heapMb: () => Promise.resolve(40),
  waitForBoot: () => Promise.resolve(0),
  waitForQuiet: () => Promise.resolve({ settleMs: 0, freezeMs: 0 }),
}));

const visit = { name: "friend-log", path: "/social/friend-log", expectedName: "friend-log" };
const budgets = { ...BUDGETS.smoke, remountCycles: 1, hangTimeoutMs: 80 };
const historyRow = "<tr><td>Friend</td><td>Someone</td></tr>";
const emptyRow = '<tr><td colspan="2">No rows</td></tr>';
const hiddenRow = historyRow.replace("<tr>", "<tr hidden>");

async function setupRemount(hash: string, view: string, rows: string) {
  window.history.replaceState(null, "", `#${hash}`);
  document.body.innerHTML = `<main><div data-testid="${view}-view"><table><tbody>${rows}</tbody></table></div></main>`;
  for (const row of document.querySelectorAll("tr")) {
    Object.defineProperty(row, "checkVisibility", { value: () => !row.hasAttribute("hidden") });
  }
  vi.stubGlobal("pageCheck", {
    navigate: () => undefined,
    snapshot: () => ({ now: 0, longTasks: [], errors: [], domNodes: document.querySelectorAll("*").length }),
  });
  const { runner } = await createRunner("", "", { surface: [], profile: "real", seed: 0, eventsPerSecond: 0, dashboardId: "" }, budgets);
  return remountCycles(runner, [visit], budgets);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  window.history.replaceState(null, "", "/");
});

describe("Friend Log remount cycle", () => {
  test.each([
    ["/feed", "feed"],
    [visit.path, "feed"],
    ["/dashboard/example", "friend-log"],
  ])("rejects rows with hash %s and view %s", async (hash, view) => {
    vi.useFakeTimers();
    const result = setupRemount(hash, view, historyRow);
    await vi.advanceTimersByTimeAsync(budgets.hangTimeoutMs);
    expect((await result).failures).toEqual([expect.stringContaining("during remount cycle 1")]);
  });

  test.each([
    ["missing", emptyRow],
    ["hidden", hiddenRow],
  ])("fails when history rows are still %s at the hang timeout", async (_condition, rows) => {
    vi.useFakeTimers();
    const completed = vi.fn();
    const result = setupRemount(visit.path, "friend-log", rows).then(completed);
    await vi.advanceTimersByTimeAsync(budgets.hangTimeoutMs - 1);
    expect(completed).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ failures: [expect.stringContaining(`within ${budgets.hangTimeoutMs} ms`)] }));
    await result;
  });

  test("passes when the expected view renders history rows at its route", async () => {
    expect((await setupRemount(visit.path, "friend-log", historyRow)).failures).toEqual([]);
  });
});
