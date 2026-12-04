import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { defineComponent, h, KeepAlive, ref } from "vue";
import { i18n } from "@/plugins/i18n";
import { groupCalendarRequest } from "@/api/group-request-calendar";
import { jamRequest } from "@/api/jam";
import { miscRequest } from "@/api/misc";
import { queryClient } from "@/queries/client";
import GroupCalendarDiscovery from "@/views/Tools/components/GroupCalendarDiscovery.vue";
import InfoPushDialog from "@/views/Tools/dialogs/InfoPushDialog.vue";
import Jams from "@/views/Tools/Jams.vue";

const mocks = vi.hoisted(() => ({
  request: vi.fn<(path: string, options: unknown) => Promise<unknown>>(),
  showAvatar: vi.fn(),
  showWorld: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/services/request", () => ({ request: mocks.request }));
vi.mock("@/coordinators/avatar-coordinator", () => ({ showAvatarDialog: mocks.showAvatar }));
vi.mock("@/coordinators/world-coordinator", () => ({ showWorldDialog: mocks.showWorld }));
vi.mock("@/coordinators/group-dialog-coordinator", () => ({ showGroupDialog: vi.fn() }));
vi.mock("@/coordinators/date-coordinator", () => ({ formatDateFilter: (date: string) => date }));
vi.mock("@/stores/user", () => ({ useUserStore: () => ({}) }));
vi.mock("@/stores/settings/appearance", () => ({
  useAppearanceSettingsStore: () => ({ isDataTableStriped: ref(false), tablePageSizes: [12, 25, 50], tablePageSize: 12 }),
}));
vi.mock("@/stores/gallery", () => ({ useGalleryStore: () => ({ showFullscreenImageDialog: vi.fn() }) }));
vi.mock("@/stores/vrcx-messages", () => ({ logError: vi.fn() }));
vi.mock("@/plugins/router", () => ({ router: {}, initRouter: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/views/Tools/components/GroupCalendarEventCard.vue", () => ({
  default: (props: { event: { title: string } }) => h("div", props.event.title),
}));

const longTitle = "W".repeat(5000);
const global = { plugins: [i18n] };
const jam = {
  id: "jam_a",
  title: longTitle,
  state: "submissions_open",
  stateChangeDates: { submissionsOpened: "2026-11-18", submissionsClosed: "2026-11-20" },
};
const JamsHost = defineComponent({ render: () => h(KeepAlive, null, { default: () => h(Jams) }) });

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  vi.resetAllMocks();
});

afterEach(() => vi.useRealTimers());

test("pages through submissions and opens their existing dialogs without hydrating rows", async () => {
  mocks.request.mockResolvedValueOnce([jam]).mockResolvedValueOnce(
    Array.from({ length: 13 }, (_, i) => ({
      id: `submission_${i}`,
      contentId: i === 12 ? "avtr_entry" : `wrld_entry_${i}`,
      description: i ? "" : longTitle,
      created_at: "2026-11-19",
    }))
  );
  const wrapper = mount(JamsHost, { global });
  await flushPromises();
  expect(mocks.request).toHaveBeenCalledExactlyOnceWith("jams", { method: "GET", params: { type: "world" } });
  expect(wrapper.get("tbody button[title]").attributes("title")).toBe(longTitle);
  expect(wrapper.get("tbody button[title] span").classes()).toContain("truncate");
  expect(wrapper.get("table").classes()).toContain("table-fixed");
  expect(wrapper.text()).toContain("2026-11-20");

  await wrapper.get("tbody button[title]").trigger("click");
  await flushPromises();
  expect(mocks.request).toHaveBeenLastCalledWith("jams/jam_a/submissions", { method: "GET" });
  expect(wrapper.findAll("tbody tr")).toHaveLength(12);
  await wrapper.get("tbody button[title]").trigger("click");
  expect(mocks.showWorld).toHaveBeenCalledExactlyOnceWith("wrld_entry_0");
  await wrapper
    .findAll("button")
    .find((button) => button.text() === "Next")
    ?.trigger("click");
  await flushPromises();
  expect(wrapper.findAll("tbody tr")).toHaveLength(1);
  await wrapper.get('button[title="avtr_entry"]').trigger("click");
  expect(mocks.showAvatar).toHaveBeenCalledExactlyOnceWith("avtr_entry");
  await wrapper.get("input").setValue("avtr_entry");
  await flushPromises();
  expect(wrapper.findAll("tbody tr")).toHaveLength(1);
  expect(wrapper.find('button[title="avtr_entry"]').exists()).toBe(true);
  wrapper.unmount();

  const reopened = mount(JamsHost, { global });
  await flushPromises();
  await reopened.get("tbody button[title]").trigger("click");
  await flushPromises();
  expect(mocks.request).toHaveBeenCalledTimes(2);
  reopened.unmount();
});

test("handles nullish jam and submission fields when searching and distinguishes nodata from nomatch", async () => {
  mocks.request.mockResolvedValueOnce([]).mockResolvedValueOnce([
    {
      id: "jam_nullish",
      title: null,
      state: "submissions_open",
      stateChangeDates: {},
    },
    {
      id: "jam_named",
      title: "Spring Jam",
      state: "closed",
      stateChangeDates: { closed: "2026-11-20" },
    },
  ]);
  mocks.request.mockResolvedValueOnce([
    { id: "sub_nullish", contentId: null, description: null, created_at: "2026-11-19" },
    { id: "sub_valid", contentId: "wrld_spring", description: "Garden World", created_at: "2026-11-19" },
  ]);

  const emptyWrapper = mount(JamsHost, { global });
  await flushPromises();
  expect(emptyWrapper.text()).toContain("No data");
  emptyWrapper.unmount();

  queryClient.clear();
  const wrapper = mount(JamsHost, { global });
  await flushPromises();
  await wrapper.get("input").setValue("spring");
  await flushPromises();
  expect(wrapper.findAll("tbody tr")).toHaveLength(1);
  expect(wrapper.text()).toContain("Spring Jam");

  await wrapper.get("input").setValue("missing jam");
  await flushPromises();
  expect(wrapper.text()).toContain("No matching records");

  await wrapper.get("input").setValue("spring");
  await flushPromises();
  await wrapper.get('tbody button[title="Spring Jam"]').trigger("click");
  await flushPromises();
  await wrapper.get("input").setValue("garden");
  await flushPromises();
  expect(wrapper.findAll("tbody tr")).toHaveLength(1);
  expect(wrapper.text()).toContain("Garden World");

  await wrapper.get("input").setValue("missing submission");
  await flushPromises();
  expect(wrapper.text()).toContain("No matching records");
  wrapper.unmount();
});

test("switches discovery scopes, pages with the returned cursor, and reuses read pages", async () => {
  mocks.request
    .mockResolvedValueOnce({ results: [{ id: "live", title: "Live event" }] })
    .mockResolvedValueOnce({ results: [{ id: "upcoming", title: "Upcoming event" }], nextCursor: "page-2" })
    .mockResolvedValueOnce({ results: [{ id: "next", title: "Next event" }] });
  const wrapper = mount(GroupCalendarDiscovery, { global });
  await flushPromises();
  expect(wrapper.text()).toContain("Live event");
  expect(mocks.request).toHaveBeenLastCalledWith("calendar/discover", { method: "GET", params: { scope: "live", n: 12 } });
  await wrapper
    .findAll("button")
    .find((button) => button.text() === "Upcoming")
    ?.trigger("click");
  await flushPromises();
  expect(wrapper.text()).toContain("Upcoming event");
  await wrapper
    .findAll("button")
    .find((button) => button.text() === "Next")
    ?.trigger("click");
  await flushPromises();
  expect(wrapper.text()).toContain("Next event");
  expect(mocks.request).toHaveBeenLastCalledWith("calendar/discover", { method: "GET", params: { nextCursor: "page-2", n: 12 } });
  await wrapper
    .findAll("button")
    .find((button) => button.text() === "Previous")
    ?.trigger("click");
  await flushPromises();
  expect(wrapper.text()).toContain("Upcoming event");
  expect(mocks.request).toHaveBeenCalledTimes(3);
  wrapper.unmount();
});

test("waits for shelf expansion and reuses the loaded result after collapse", async () => {
  mocks.request.mockResolvedValueOnce([{ id: "ips_a", type: "ContentShelf", data: { title: longTitle }, tags: ["user-all"] }]).mockResolvedValueOnce({
    responseType: "instance",
    results: [{ location: "wrld_a:1", worldId: "wrld_a", displayName: longTitle, userCount: 10, capacity: 20 }],
  });
  const wrapper = mount(InfoPushDialog, {
    props: { isInfoPushDialogVisible: true },
    global: {
      ...global,
      stubs: { Dialog: { template: "<div><slot /></div>" }, DialogContent: { template: "<div><slot /></div>" }, DialogTitle: true, TooltipWrapper: true },
    },
  });
  await flushPromises();
  expect(mocks.request).toHaveBeenCalledTimes(1);
  const disclosure = wrapper.get("button[aria-expanded=false]");
  await disclosure.trigger("click");
  await flushPromises();
  expect(disclosure.attributes("aria-expanded")).toBe("true");
  expect(mocks.request).toHaveBeenLastCalledWith("infoPush/ips_a/content", { method: "GET", params: undefined });
  expect(wrapper.text()).toContain("10/20");
  expect(wrapper.get("li button span").classes()).toContain("truncate");
  await wrapper.get("li button").trigger("click");
  expect(mocks.showWorld).toHaveBeenCalledExactlyOnceWith("wrld_a");
  await disclosure.trigger("click");
  expect(wrapper.find("li").exists()).toBe(false);
  await disclosure.trigger("click");
  await flushPromises();
  expect(wrapper.text()).toContain("10/20");
  expect(mocks.request).toHaveBeenCalledTimes(2);
  wrapper.unmount();
});

test.each([
  { name: "Live", minutes: 2, open: () => groupCalendarRequest.discoverGroupCalendars("live"), result: { results: [] } },
  { name: "Upcoming", minutes: 5, open: () => groupCalendarRequest.discoverGroupCalendars("upcoming"), result: { results: [] } },
  { name: "Jams", minutes: 15, open: () => jamRequest.getJams("world"), result: [] },
  { name: "Submissions", minutes: 15, open: () => jamRequest.getSubmissions("jam_a"), result: [] },
  { name: "Info Push", minutes: 5, open: () => miscRequest.getInfoPushContent("ips_a"), result: { responseType: "instance", results: [] } },
])("refreshes $name only on demand after $minutes minutes", async ({ open, minutes, result }) => {
  vi.useFakeTimers();
  mocks.request.mockResolvedValue(result);
  await open();
  vi.advanceTimersByTime(minutes * 60_000 - 1);
  await open();
  expect(mocks.request).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(mocks.request).toHaveBeenCalledTimes(1);
  await Promise.all([open(), open()]);
  expect(mocks.request).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(30 * 60_000);
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  expect(mocks.request).toHaveBeenCalledTimes(2);
});
