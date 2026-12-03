import { describe, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import type { ModerationRow } from "../../../../src/components/dialogs/GroupDialog/group-moderation-types";

const mocks = vi.hoisted(() => ({
  showModerationReportDialog: vi.fn<(...args: unknown[]) => void>(),
}));

vi.mock("@/stores/moderation", () => ({
  useModerationStore: () => ({ showModerationReportDialog: mocks.showModerationReportDialog }),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock("@/components/ui/context-menu/ContextMenuContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/context-menu/ContextMenuItem.vue", () => ({
  default: {
    props: ["disabled"],
    emits: ["click"],
    template: '<button class="menu-item" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}));

import GroupModerationRowMenu from "../../../../src/components/dialogs/GroupDialog/GroupModerationRowMenu.vue";

function mountMenu(permissions: string[]) {
  const member: ModerationRow = { userId: "usr_1", user: { displayName: "Alice" } };
  const groupRef = { myMember: { permissions } };
  return mount(GroupModerationRowMenu, {
    props: {
      member,
      groupRef,
    },
  });
}

describe("GroupModerationRowMenu.vue", () => {
  test("history emits show-history and report opens the report dialog", async () => {
    const wrapper = mountMenu(["group-audit-view"]);
    const [history, report] = wrapper.findAll(".menu-item");
    if (!history || !report) {
      throw new Error("menu items not found");
    }

    await history.trigger("click");
    expect(wrapper.emitted("show-history")).toEqual([["usr_1", "Alice"]]);

    await report.trigger("click");
    expect(mocks.showModerationReportDialog).toHaveBeenCalledWith({
      type: "user",
      contentId: "usr_1",
      contentName: "Alice",
    });
  });

  test("history is disabled without group-audit-view", () => {
    const wrapper = mountMenu([]);
    const history = wrapper.findAll(".menu-item").at(0);
    if (!history) {
      throw new Error("history menu item not found");
    }
    expect(history.attributes("disabled")).toBeDefined();
  });
});
