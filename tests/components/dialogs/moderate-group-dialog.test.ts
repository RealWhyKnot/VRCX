import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => {
  const userObject: { id?: string; displayName?: string } = {};
  return {
    showGroupMemberModerationDialog: vi.fn<(...args: unknown[]) => void>(),
    currentUserGroups: { __v_isRef: true, value: new Map<string, unknown>() },
    moderateGroupDialog: {
      __v_isRef: true,
      value: { visible: false, groupId: "", userId: "", userObject },
    },
  };
});

vi.mock("pinia", async (i) => ({ ...(await i<Record<string, unknown>>()), storeToRefs: (s: unknown) => s }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("../../../src/composables/use-user-display", () => ({ useUserDisplay: () => ({ userImage: () => "" }) }));
vi.mock("../../../src/stores/group", () => ({
  useGroupStore: () => ({
    currentUserGroups: mocks.currentUserGroups,
    moderateGroupDialog: mocks.moderateGroupDialog,
  }),
}));
vi.mock("../../../src/api/query-request", () => ({ queryRequest: { fetch: vi.fn(() => Promise.resolve({ ref: {} })) } }));
vi.mock("../../../src/coordinators/group-dialog-coordinator", () => ({
  showGroupMemberModerationDialog: (...a: unknown[]) => mocks.showGroupMemberModerationDialog(...a),
}));
vi.mock("@/components/ui/dialog/Dialog.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogContent.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogHeader.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogTitle.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/dialog/DialogFooter.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/button/Button.vue", () => ({
  default: {
    props: ["disabled"],
    emits: ["click"],
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}));
vi.mock("../../../src/components/ui/virtual-combobox/VirtualCombobox.vue", () => ({
  default: { template: "<div />" },
}));

import ModerateGroupDialog from "../../../src/components/dialogs/ModerateGroupDialog.vue";

function mountDialog(permissions: string[]) {
  mocks.showGroupMemberModerationDialog.mockClear();
  mocks.currentUserGroups.value = new Map([["grp_a", { id: "grp_a", myMember: { permissions } }]]);
  mocks.moderateGroupDialog.value = {
    visible: true,
    groupId: "grp_a",
    userId: "usr_1",
    userObject: { id: "usr_1", displayName: "Bob" },
  };
  const wrapper = mount(ModerateGroupDialog);
  const historyButton = wrapper.findAll("button").find((b) => b.text() === "dialog.group_member_moderation.group_history");
  if (!historyButton) {
    throw new Error("history button not found");
  }
  return { wrapper, historyButton };
}

describe("ModerateGroupDialog.vue", () => {
  it("opens the group history for the user and closes itself", async () => {
    const { historyButton } = mountDialog(["group-audit-view"]);

    expect(historyButton.attributes("disabled")).toBeUndefined();
    await historyButton.trigger("click");

    expect(mocks.showGroupMemberModerationDialog).toHaveBeenCalledWith("grp_a", "", "", {
      id: "usr_1",
      displayName: "Bob",
    });
    expect(mocks.moderateGroupDialog.value.visible).toBe(false);
  });

  it("disables group history without group-audit-view", () => {
    const { historyButton } = mountDialog(["group-members-manage"]);

    expect(historyButton.attributes("disabled")).toBeDefined();
  });
});
