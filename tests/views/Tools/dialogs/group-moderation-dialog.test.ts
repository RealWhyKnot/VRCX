import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  groupStore: { currentUserGroups: { __v_isRef: true, value: new Map<string, unknown>() } },
  getGroupJoinRequests: vi.fn<(params: { groupId: string }) => Promise<unknown>>(),
  showGroupMemberModerationDialog: vi.fn<(...args: unknown[]) => void>(),
}));

vi.mock("pinia", async (i) => ({ ...(await i<Record<string, unknown>>()), storeToRefs: (s: unknown) => s }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("../../../../src/stores/group", () => ({ useGroupStore: () => mocks.groupStore }));
vi.mock("../../../../src/api/group", () => ({ groupRequest: { getGroupJoinRequests: mocks.getGroupJoinRequests } }));
vi.mock("../../../../src/coordinators/group-dialog-coordinator", () => ({
  showGroupMemberModerationDialog: mocks.showGroupMemberModerationDialog,
}));
vi.mock("@/components/ui/dialog/Dialog.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogContent.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogHeader.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogTitle.vue", () => ({ default: { template: "<h2><slot /></h2>" } }));
vi.mock("@/components/ui/avatar/Avatar.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/avatar/AvatarFallback.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/avatar/AvatarImage.vue", () => ({ default: { template: "<img />" } }));
vi.mock("@/components/ui/button/Button.vue", () => ({
  default: { emits: ["click"], template: "<button @click=\"$emit('click')\"><slot /></button>" },
}));
vi.mock("@/components/ui/data-table/DataTableEmpty.vue", () => ({
  default: { template: '<div data-testid="empty" />' },
}));
vi.mock("@/components/ui/input-group/InputGroupSearch.vue", () => ({
  default: {
    props: ["modelValue", "size"],
    emits: ["update:modelValue"],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
}));
vi.mock("@/components/ui/tooltip/TooltipWrapper.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));

import GroupModerationDialog from "../../../../src/views/Tools/dialogs/GroupModerationDialog.vue";

const group = (id: string, permissions: string[]) => ({ id, name: id, myMember: { permissions } });

async function mountDialog() {
  const wrapper = mount(GroupModerationDialog, {
    props: { visible: false },
  });
  await wrapper.setProps({ visible: true });
  await flushPromises();
  return wrapper;
}

describe("GroupModerationDialog.vue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads join request counts for groups with invite permission, capped at 100+", async () => {
    mocks.groupStore.currentUserGroups.value = new Map([
      ["grp_full", group("grp_full", ["group-invites-manage"])],
      ["grp_few", group("grp_few", ["*"])],
      ["grp_bans", group("grp_bans", ["group-bans-manage"])],
      ["grp_member", group("grp_member", [])],
    ]);
    mocks.getGroupJoinRequests.mockImplementation(({ groupId }: { groupId: string }) =>
      Promise.resolve({ json: new Array(groupId === "grp_full" ? 100 : 3).fill({}) })
    );

    const wrapper = await mountDialog();

    expect(mocks.getGroupJoinRequests.mock.calls.map(([p]) => (typeof p === "object" && "groupId" in p ? p.groupId : ""))).toEqual(["grp_full", "grp_few"]);
    expect(wrapper.text()).not.toContain("grp_member");
    const counts = wrapper.findAll('[data-testid="join-request-count"]');
    expect(counts.map((c) => c.text())).toEqual(["100+", "3"]);

    const fewButton = counts.at(1);
    if (!fewButton) {
      throw new Error("count button not found");
    }
    await fewButton.trigger("click");
    expect(mocks.showGroupMemberModerationDialog).toHaveBeenCalledWith("grp_few", "", "join");
  });

  it("filters groups by name without re-fetching counts", async () => {
    mocks.groupStore.currentUserGroups.value = new Map([
      ["grp_alpha", group("grp_alpha", ["*"])],
      ["grp_beta", group("grp_beta", ["*"])],
    ]);
    mocks.getGroupJoinRequests.mockResolvedValue({ json: [] });

    const wrapper = await mountDialog();

    await wrapper.find("input").setValue(" ALP ");
    await flushPromises();

    expect(wrapper.text()).toContain("grp_alpha");
    expect(wrapper.text()).not.toContain("grp_beta");
    expect(mocks.getGroupJoinRequests).toHaveBeenCalledTimes(2);
  });

  it("ignores a load that finishes after the dialog was closed and reopened", async () => {
    mocks.groupStore.currentUserGroups.value = new Map([["grp_a", group("grp_a", ["*"])]]);
    let resolveOld!: (value: unknown) => void;
    let resolveNew!: (value: unknown) => void;
    mocks.getGroupJoinRequests
      .mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (resolveNew = resolve)));

    const wrapper = await mountDialog();
    await wrapper.setProps({ visible: false });
    await wrapper.setProps({ visible: true });
    resolveOld({ json: new Array(5).fill({}) });
    await flushPromises();

    expect(wrapper.find('[data-testid="join-request-count"]').exists()).toBe(false);
    expect(wrapper.find("button").attributes("disabled")).toBeDefined();

    resolveNew({ json: new Array(2).fill({}) });
    await flushPromises();

    expect(wrapper.find('[data-testid="join-request-count"]').text()).toBe("2");
    expect(wrapper.find("button").attributes("disabled")).toBeUndefined();
    expect(wrapper.find("button").attributes("aria-label")).toBe("common.actions.refresh");
  });

  it("loads join request counts with bounded concurrency of 4 and shows loading indicators", async () => {
    const ids = ["grp_1", "grp_2", "grp_3", "grp_4", "grp_5", "grp_6"];
    mocks.groupStore.currentUserGroups.value = new Map(ids.map((id) => [id, group(id, ["group-invites-manage"])]));
    let inFlight = 0;
    let peakInFlight = 0;
    const resolvers = new Map<string, (value: unknown) => void>();
    mocks.getGroupJoinRequests.mockImplementation(({ groupId }: { groupId: string }) => {
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      return new Promise((resolve) => {
        resolvers.set(groupId, (value) => {
          inFlight--;
          resolve(value);
        });
      });
    });

    const wrapper = mount(GroupModerationDialog, { props: { visible: false } });
    await wrapper.setProps({ visible: true });
    await flushPromises();

    expect(peakInFlight).toBe(4);
    expect(inFlight).toBe(4);
    expect(wrapper.findAll('[data-testid="join-request-loading"]')).toHaveLength(6);

    for (const id of ids.slice(0, 4)) {
      resolvers.get(id)?.({ json: [{}] });
    }
    await flushPromises();
    expect(peakInFlight).toBe(4);
    expect(inFlight).toBe(2);

    for (const id of ids.slice(4)) {
      resolvers.get(id)?.({ json: [{}, {}] });
    }
    await flushPromises();

    expect(wrapper.findAll('[data-testid="join-request-loading"]')).toHaveLength(0);
    expect(wrapper.findAll('[data-testid="join-request-count"]').map((el) => el.text())).toEqual(["1", "1", "1", "1", "2", "2"]);
  });
});
