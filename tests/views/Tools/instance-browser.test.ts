import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  savePictureOwner: vi.fn<(...args: string[]) => Promise<void>>(() => Promise.resolve()),
  discoverInstances: vi.fn<(query: string) => Promise<unknown>>(),
  getActiveInstances: vi.fn<(params: { n: number; offset: number }) => Promise<unknown>>(),
  selfInvite: vi.fn<(params: { worldId: string; instanceId: string; shortName?: string }) => Promise<unknown>>(),
  showLaunchDialog: vi.fn<(location: string, shortName: string | null) => Promise<void>>(),
  showWorldDialog: vi.fn<(tag: string, shortName?: string | null) => void>(),
  showGroupDialog: vi.fn<(groupId: string) => void>(),
  showPreviousInstancesInfoDialog: vi.fn<(location: string) => void>(),
  runNewInstanceSelfInviteFlow: vi.fn<(worldId: string) => void>(),
  copyToClipboard: vi.fn<(text: string, message?: string) => void>(),
  openInstanceLog: vi.fn<(filters: unknown) => void>(),
  toastSuccess: vi.fn<(message: string) => void>(),
  logError: vi.fn<(err: unknown) => void>(),
  toastInfo: vi.fn<(message: string) => void>(),
  showUserDialog: vi.fn<(userId: string) => void>(),
  getAvatarImages: vi.fn<(params: { fileId: string }) => Promise<{ json: unknown }>>(),
  getUser: vi.fn<(params: { userId: string }) => Promise<{ json?: { iconUrl?: string }; ref: { displayName: string } }>>(),
  friends: new Map<string, { id: string; ref: Record<string, unknown> }>(),
  cachedUsers: new Map<string, Record<string, unknown>>(),
  cachedWorlds: new Map<string, { authorId?: string }>(),
}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("vue-sonner", () => ({ toast: { success: mocks.toastSuccess, info: mocks.toastInfo } }));
vi.mock("../../../src/api/image", () => ({ imageRequest: { getAvatarImages: mocks.getAvatarImages } }));
vi.mock("../../../src/api/user", () => ({ userRequest: { getUser: mocks.getUser } }));
vi.mock("../../../src/coordinators/user-coordinator", () => ({ showUserDialog: mocks.showUserDialog }));
vi.mock("../../../src/coordinators/group-dialog-coordinator", () => ({ showGroupDialog: mocks.showGroupDialog }));
vi.mock("../../../src/coordinators/instance-log-coordinator", () => ({ openInstanceLog: mocks.openInstanceLog }));
vi.mock("../../../src/coordinators/invite-coordinator", () => ({ runNewInstanceSelfInviteFlow: mocks.runNewInstanceSelfInviteFlow }));
vi.mock("../../../src/shared/utils/app-actions", () => ({ copyToClipboard: mocks.copyToClipboard }));
vi.mock("../../../src/shared/utils/user", () => ({ userImage: (user: { userIcon?: string }) => user.userIcon ?? "" }));
vi.mock("../../../src/stores/friend", () => ({ useFriendStore: () => ({ friends: mocks.friends }) }));
vi.mock("../../../src/stores/user", () => ({ useUserStore: () => ({ cachedUsers: mocks.cachedUsers }) }));
vi.mock("../../../src/stores/world", () => ({ useWorldStore: () => ({ cachedWorlds: mocks.cachedWorlds }) }));
vi.mock("../../../src/api/instance", () => ({
  instanceRequest: { discoverInstances: mocks.discoverInstances, getActiveInstances: mocks.getActiveInstances, selfInvite: mocks.selfInvite },
}));
vi.mock("../../../src/coordinators/world-coordinator", () => ({ showWorldDialog: mocks.showWorldDialog }));
vi.mock("../../../src/stores/vrcx-messages", () => ({ logError: mocks.logError }));
vi.mock("../../../src/coordinators/instance-sighting-coordinator", () => ({ recordDiscoveredSightings: vi.fn<() => void>() }));
vi.mock("../../../src/services/database", () => ({ database: { savePictureOwner: mocks.savePictureOwner } }));
vi.mock("../../../src/stores/launch", () => ({ useLaunchStore: () => ({ showLaunchDialog: mocks.showLaunchDialog }) }));
vi.mock("../../../src/stores/invite", async () => {
  const { defineStore } = await import("pinia");
  const { ref } = await import("vue");
  return {
    useInviteStore: defineStore("Invite", () => ({
      canOpenInstanceInGame: ref(false),
    })),
  };
});
vi.mock("../../../src/stores/instance", async () => {
  const { defineStore } = await import("pinia");
  const { ref } = await import("vue");
  return {
    useInstanceStore: defineStore("instance", () => ({
      instanceCategories: ref([{ id: "cat_1", name: "Hangout" }]),
      instanceVibes: ref([{ id: "vibe_1", title: "Chill" }]),
      loadInstanceCategoriesAndVibes: () => Promise.resolve(),
      showPreviousInstancesInfoDialog: mocks.showPreviousInstancesInfoDialog,
    })),
  };
});

import InstanceBrowser from "../../../src/views/Tools/InstanceBrowser.vue";

const LONG = "W".repeat(5000);
const mountOptions = { global: { stubs: { TooltipWrapper: { template: "<div><slot /></div>" } } } };

function row(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    worldId: "wrld_1",
    instanceId: `${id}~region(eu)`,
    location: `wrld_1:${id}~region(eu)`,
    shortName: "abcd",
    userCount: 12,
    capacity: 40,
    region: "eu",
    type: "public",
    categoryId: "cat_1",
    vibeIds: ["vibe_1"],
    ownerName: "Night Owls",
    world: { id: "wrld_1", name: "Rooftop", authorId: "usr_mika", authorName: "Mika", thumbnailImageUrl: "https://example.test/t.png" },
    ...overrides,
  };
}

function icon(id: string): string {
  return `https://api.vrchat.cloud/api/1/image/file_${id}/1/256`;
}

async function open(options: { global: { stubs: Record<string, { template: string }> } } = mountOptions) {
  const wrapper = mount(InstanceBrowser, options);
  await wrapper.get('[data-testid="refresh"]').trigger("click");
  await flushPromises();
  return wrapper;
}

describe("InstanceBrowser.vue", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mocks.friends.clear();
    mocks.cachedUsers.clear();
    mocks.cachedWorlds.clear();
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1"), row("2", { world: { id: "wrld_1", name: "Cinema" } })] });
    mocks.getActiveInstances.mockResolvedValue([row("9")]);
    mocks.selfInvite.mockResolvedValue({});
    mocks.showLaunchDialog.mockResolvedValue();
  });

  test("lists discovered instances with compact metadata and without vibe bloat", async () => {
    const wrapper = await open();
    const cards = wrapper.findAll('[data-testid="instance-card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.text()).toContain("Rooftop");
    expect(cards[0]?.text()).toContain("12/40");
    expect(cards[0]?.text()).toContain("Hangout");
    expect(cards[0]?.text()).not.toContain("Chill");
    expect(cards[0]?.text()).not.toContain("view.tools.instance_browser.friends_here");
    expect(cards[0]?.find(".flags.eu").exists()).toBe(true);
  });

  test("opens the launch dialog for a card", async () => {
    const wrapper = await open();
    await wrapper.get('[data-testid="launch"]').trigger("click");
    expect(mocks.showLaunchDialog).toHaveBeenCalledWith("wrld_1:1~region(eu)", "abcd");
  });

  test("sends a self invite and confirms it", async () => {
    const wrapper = await open();
    await wrapper.get('[data-testid="invite"]').trigger("click");
    await flushPromises();
    expect(mocks.selfInvite).toHaveBeenCalledWith({ worldId: "wrld_1", instanceId: "1~region(eu)", shortName: "abcd" });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("message.invite.self_sent");
  });

  test("opens user or group dialog when clicking host name", async () => {
    mocks.discoverInstances.mockResolvedValue({
      instances: [
        row("1", { ownerId: "usr_host", ownerName: "Host Alice" }),
        row("2", { ownerId: "grp_owls", ownerName: "Night Owls" }),
        row("3", { ownerId: "", ownerName: "Plain Host" }),
      ],
    });
    const wrapper = await open();
    const owners = wrapper.findAll('[data-testid="instance-owner"]');
    expect(owners).toHaveLength(3);
    expect(owners[0]?.element.tagName).toBe("BUTTON");
    await owners[0]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_host");
    expect(owners[1]?.element.tagName).toBe("BUTTON");
    await owners[1]?.trigger("click");
    expect(mocks.showGroupDialog).toHaveBeenCalledWith("grp_owls");
    expect(owners[2]?.element.tagName).toBe("SPAN");
  });

  test("separates displayName from clickable worldAuthorName", async () => {
    mocks.cachedWorlds.set("wrld_2", { authorId: "usr_cached_author" });
    mocks.discoverInstances.mockResolvedValue({
      instances: [
        row("1", { displayName: "Late Night Jam" }),
        row("2", {
          worldId: "wrld_2",
          location: "wrld_2:2~region(eu)",
          world: { id: "wrld_2", name: "Cinema", authorName: "Cached Author" },
        }),
        row("3", {
          worldId: "wrld_3",
          location: "wrld_3:3~region(eu)",
          world: { id: "wrld_3", name: "Lounge", authorName: "No Id Author" },
        }),
      ],
    });
    const wrapper = await open();
    expect(wrapper.get('[data-testid="instance-display-name"]').text()).toBe("Late Night Jam");
    const authors = wrapper.findAll('[data-testid="world-author"]');
    expect(authors).toHaveLength(3);
    expect(authors[0]?.text()).toBe("Mika");
    await authors[0]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_mika");
    await authors[1]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_cached_author");
    expect(authors[2]?.element.tagName).toBe("SPAN");
  });

  test("opens Sightings filtered to a card's creator with creatorName", async () => {
    mocks.discoverInstances.mockResolvedValue({
      instances: [row("1", { ownerId: "grp_owls", ownerName: "Night Owls" }), row("2", { ownerId: "usr_solo", ownerName: "" }), row("3", { ownerName: "" })],
    });
    const wrapper = await open();
    const buttons = wrapper.findAll('[data-testid="creator-history"]');
    expect(buttons).toHaveLength(2);
    await buttons[0]?.trigger("click");
    expect(mocks.openInstanceLog).toHaveBeenCalledWith({ creator: "grp_owls", creatorName: "Night Owls" });
    await buttons[1]?.trigger("click");
    expect(mocks.openInstanceLog).toHaveBeenCalledWith({ creator: "usr_solo" });
  });

  test("exposes native context menu actions on cards", async () => {
    const wrapper = await open({
      global: {
        stubs: {
          TooltipWrapper: { template: "<div><slot /></div>" },
          ContextMenu: { template: "<div><slot /></div>" },
          ContextMenuTrigger: { template: "<div><slot /></div>" },
          ContextMenuContent: { template: '<div data-testid="context-menu-content"><slot /></div>' },
          ContextMenuItem: { template: '<button type="button" v-bind="$attrs"><slot /></button>' },
          ContextMenuSeparator: { template: "<hr />" },
        },
      },
    });
    const menu = wrapper.findAll('[data-testid="context-menu-content"]')[0];
    expect(menu?.exists()).toBe(true);
    await menu?.get('[data-testid="context-launch"]').trigger("click");
    expect(mocks.showLaunchDialog).toHaveBeenCalledWith("wrld_1:1~region(eu)", "abcd");
    const menuButtons = menu?.findAll("button") ?? [];
    await menuButtons.find((button) => button.text().includes("common.actions.view_details"))?.trigger("click");
    expect(mocks.showWorldDialog).toHaveBeenCalledWith("wrld_1:1~region(eu)", "abcd");
    await menuButtons.find((button) => button.text().includes("dialog.world.actions.share"))?.trigger("click");
    expect(mocks.copyToClipboard).toHaveBeenCalledWith("https://vrchat.com/home/world/wrld_1", "message.world.url_copied");
    await menuButtons.find((button) => button.text().includes("dialog.world.actions.new_instance_and_self_invite"))?.trigger("click");
    expect(mocks.runNewInstanceSelfInviteFlow).toHaveBeenCalledWith("wrld_1");
    await menuButtons.find((button) => button.text().includes("dialog.world.actions.show_previous_instances"))?.trigger("click");
    expect(mocks.showPreviousInstancesInfoDialog).toHaveBeenCalledWith("wrld_1:1~region(eu)");
  });

  test("narrows the cards with the search box and shows nomatch when filters hide all results", async () => {
    const wrapper = await open();
    const search = wrapper.get('input[maxlength="100"]');
    await search.setValue("cinema");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(1);
    await search.setValue("no such world");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(0);
    expect(wrapper.text()).toContain("common.no_matching_records");
    await wrapper.get('[data-testid="clear-filters"]').trigger("click");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(2);
  });

  test("shows nodata when no instances are returned without active filters", async () => {
    mocks.discoverInstances.mockResolvedValue({ instances: [] });
    const wrapper = await open();
    expect(wrapper.text()).toContain("common.no_data");
  });

  test("finds instances by creator id and by the people known to be inside", async () => {
    mocks.friends.set("usr_f", {
      id: "usr_f",
      ref: { id: "usr_f", displayName: "Rina", userIcon: icon("f"), profilePicOverride: "", location: "wrld_1:2~region(eu)" },
    });
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { ownerId: "usr_host" }), row("2", { ownerId: "usr_other", friendIcons: [icon("f")] })] });
    const wrapper = await open();
    const search = wrapper.get('input[maxlength="100"]');
    await search.setValue("USR_HOST");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(1);
    expect(wrapper.get('[data-testid="instance-card"]').text()).toContain("Rooftop");
    await search.setValue("usr_ho");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(0);
    await search.setValue("rina");
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(1);
  });

  test("keeps oversized names inside truncating elements", async () => {
    mocks.discoverInstances.mockResolvedValue({
      instances: [
        row("1", {
          displayName: LONG,
          description: LONG,
          ownerId: "usr_long",
          ownerName: LONG,
          userCount: 123456789,
          capacity: 987654321,
          queueSize: 99999999,
          world: { id: "wrld_1", name: LONG, authorId: "usr_long_author", authorName: LONG },
        }),
      ],
    });
    const wrapper = await open();
    const card = wrapper.get('[data-testid="instance-card"]');
    expect(card.classes()).toContain("overflow-hidden");
    const holders = card.findAll("*").filter((node) => node.element.children.length === 0 && node.text().includes(LONG));
    expect(holders.length).toBeGreaterThan(0);
    for (const holder of holders) {
      const classes = [...holder.classes(), ...(holder.element.parentElement?.className.split(" ") ?? [])];
      expect(classes.some((name) => name === "truncate" || name.startsWith("line-clamp-"))).toBe(true);
    }
  });

  test("shows friends by name first and opens their profile", async () => {
    mocks.friends.set("usr_f", {
      id: "usr_f",
      ref: { id: "usr_f", displayName: "Rina", userIcon: icon("f"), profilePicOverride: "", location: "wrld_1:1~region(eu)" },
    });
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("x"), null, icon("f")], friendIcons: [icon("f")] })] });
    const wrapper = await open();
    const faces = wrapper.findAll('[data-testid="instance-faces"] button');
    expect(faces.map((face) => face.attributes("data-testid"))).toEqual(["face-known", "face-unknown"]);
    expect(faces[0]?.attributes("aria-label")).toBe("Rina");
    await faces[0]?.trigger("click");
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_f");
    expect(wrapper.get('[data-testid="faces-hidden"]').text()).toBe("+10");
  });

  test("looks up an unknown face and opens the owner of a profile icon", async () => {
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("click1")] })] });
    mocks.getAvatarImages.mockResolvedValue({ json: { ownerId: "usr_x", name: "icon", tags: ["icon"] } });
    mocks.getUser.mockResolvedValue({ ref: { displayName: "Mika" } });
    const wrapper = await open();
    await wrapper.get('[data-testid="face-unknown"]').trigger("click");
    await flushPromises();
    expect(mocks.getAvatarImages).toHaveBeenCalledWith({ fileId: "file_click1" });
    expect(mocks.getUser).toHaveBeenCalledWith({ userId: "usr_x" });
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_x");
    expect(wrapper.get('[data-testid="face-unknown"]').attributes("aria-label")).toBe("Mika");
  });

  test("names a face after hovering it for a moment, without opening anything", async () => {
    vi.useFakeTimers();
    try {
      mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("hover1"), icon("hover2")] })] });
      mocks.getAvatarImages.mockResolvedValue({ json: { ownerId: "usr_h", name: "icon", tags: ["gallery"] } });
      mocks.getUser.mockResolvedValue({ ref: { displayName: "N".repeat(400) } });
      const wrapper = await open();
      const faces = wrapper.findAll('[data-testid="face-unknown"]');
      await faces[1]?.trigger("pointerenter");
      await vi.advanceTimersByTimeAsync(200);
      await faces[1]?.trigger("pointerleave");
      await vi.advanceTimersByTimeAsync(1000);
      expect(mocks.getAvatarImages).not.toHaveBeenCalled();
      await faces[0]?.trigger("pointerenter");
      await vi.advanceTimersByTimeAsync(400);
      await flushPromises();
      expect(mocks.getAvatarImages.mock.calls).toEqual([[{ fileId: "file_hover1" }]]);
      const after = wrapper.findAll('[data-testid="face-unknown"]');
      expect(after[0]?.attributes("aria-label")).toBe("N".repeat(400));
      expect(after[1]?.attributes("aria-label")).toBe("view.tools.instance_browser.face_look_up");
      expect(after[0]?.classes()).toEqual(expect.arrayContaining(["size-6", "shrink-0", "overflow-hidden"]));
      expect(mocks.showUserDialog).not.toHaveBeenCalled();
      await after[0]?.trigger("pointerenter");
      await vi.advanceTimersByTimeAsync(400);
      expect(mocks.getAvatarImages).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test("says so when a face is only an avatar thumbnail or the lookup fails", async () => {
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("avi1"), icon("gone1")] })] });
    mocks.getAvatarImages.mockResolvedValueOnce({ json: { ownerId: "usr_a", name: "Avatar - Fox - Image", tags: [] } }).mockRejectedValueOnce(new Error("404"));
    mocks.getUser.mockResolvedValue({ json: { iconUrl: icon("other1") }, ref: { displayName: "Uploader" } });
    const wrapper = await open();
    const faces = wrapper.findAll('[data-testid="face-unknown"]');
    await faces[0]?.trigger("click");
    await flushPromises();
    await faces[1]?.trigger("click");
    await flushPromises();
    expect(mocks.toastInfo.mock.calls).toEqual([["view.tools.instance_browser.face_is_avatar"], ["view.tools.instance_browser.face_not_found"]]);
    expect(wrapper.findAll('[data-testid="face-unknown"]')[0]?.attributes("aria-label")).toBe("view.tools.instance_browser.face_is_avatar");
    expect(mocks.showUserDialog).not.toHaveBeenCalled();
  });

  test("does not save a name it could not read", async () => {
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("noname1")] })] });
    mocks.getAvatarImages.mockResolvedValue({ json: { ownerId: "usr_n", name: "icon", tags: ["icon"] } });
    mocks.getUser.mockRejectedValue(new Error("429"));
    const wrapper = await open();
    await wrapper.get('[data-testid="face-unknown"]').trigger("click");
    await flushPromises();
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_n");
    expect(mocks.savePictureOwner).not.toHaveBeenCalled();
  });

  test("opens the uploader when their profile picture is the avatar on the face", async () => {
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userIcons: [icon("private1")] })] });
    mocks.getAvatarImages.mockResolvedValue({ json: { ownerId: "usr_w", name: "Avatar - Fox - Image", tags: [] } });
    mocks.getUser.mockResolvedValue({ json: { iconUrl: icon("private1") }, ref: { displayName: "Wearer" } });
    const wrapper = await open();
    await wrapper.get('[data-testid="face-unknown"]').trigger("click");
    await flushPromises();
    expect(mocks.getUser).toHaveBeenCalledWith({ userId: "usr_w" });
    expect(mocks.showUserDialog).toHaveBeenCalledWith("usr_w");
    expect(mocks.savePictureOwner).toHaveBeenCalledWith("file_private1", "wearer", "usr_w", "Wearer", expect.any(String));
    expect(mocks.toastInfo).not.toHaveBeenCalled();
  });

  test("keeps a crowded instance to a fixed number of faces that cannot grow the card", async () => {
    const crowd = Array.from({ length: 300 }, (_, position) => icon(`n${position}`));
    mocks.discoverInstances.mockResolvedValue({ instances: [row("1", { userCount: 123456789, userIcons: crowd, friendIcons: crowd.slice(0, 50) })] });
    const wrapper = await open();
    const strip = wrapper.get('[data-testid="instance-faces"]');
    expect(strip.findAll("button")).toHaveLength(8);
    expect(strip.classes()).toEqual(expect.arrayContaining(["h-6", "min-w-0", "overflow-hidden"]));
    expect(strip.findAll("button").every((face) => face.classes().includes("shrink-0") && face.classes().includes("size-6"))).toBe(true);
    const rest = wrapper.get('[data-testid="faces-hidden"]');
    expect(rest.text()).toBe("+123456781");
    expect(rest.classes()).toEqual(expect.arrayContaining(["truncate", "min-w-0"]));
  });

  test("shows no face row when the instance lists nobody", async () => {
    const wrapper = await open();
    expect(wrapper.find('[data-testid="instance-faces"]').exists()).toBe(false);
  });

  test("shows the failure message with a working retry button when loading fails", async () => {
    mocks.discoverInstances.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ instances: [row("1")] });
    const wrapper = await open();
    expect(wrapper.find('[data-testid="load-failed"]').exists()).toBe(true);
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(0);
    await wrapper.get('[data-testid="retry"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="load-failed"]').exists()).toBe(false);
    expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(1);
  });

  test("switches to my open instances and hides the discover filters", async () => {
    vi.useFakeTimers();
    try {
      const wrapper = mount(InstanceBrowser, mountOptions);
      await wrapper.get('[data-testid="source-active"]').trigger("click");
      await vi.advanceTimersByTimeAsync(400);
      await flushPromises();
      expect(mocks.getActiveInstances).toHaveBeenCalledWith({ n: 50, offset: 0 });
      expect(wrapper.findAll('[data-testid="instance-card"]')).toHaveLength(1);
      expect(wrapper.text()).not.toContain("view.tools.instance_browser.group_hosted");
    } finally {
      vi.useRealTimers();
    }
  });
});
