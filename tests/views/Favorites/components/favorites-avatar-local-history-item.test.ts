import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";

import type { AvatarHistoryEntry } from "../../../../src/stores/avatar";

const mocks = vi.hoisted(() => ({
  showFavoriteDialog: vi.fn<(type: string, objectId: string) => void>(),
  showAvatarDialog: vi.fn<(avatarId: string) => void>(),
  selectAvatarWithConfirmation: vi.fn<(id: string) => void>(),
  currentUser: { currentAvatar: "" },
}));

vi.mock("pinia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pinia")>();
  return {
    ...actual,
    storeToRefs: <T>(store: T) => store,
  };
});

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../../../src/stores/favorite", () => ({
  useFavoriteStore: () => ({
    showFavoriteDialog: (...args: Parameters<typeof mocks.showFavoriteDialog>) => mocks.showFavoriteDialog(...args),
  }),
}));
vi.mock("../../../../src/stores/user", () => ({
  useUserStore: () => ({
    currentUser: mocks.currentUser,
  }),
}));

vi.mock("../../../../src/coordinators/avatar-coordinator", () => ({
  showAvatarDialog: (...args: Parameters<typeof mocks.showAvatarDialog>) => mocks.showAvatarDialog(...args),
  selectAvatarWithConfirmation: (...args: Parameters<typeof mocks.selectAvatarWithConfirmation>) => mocks.selectAvatarWithConfirmation(...args),
}));

vi.mock("@/components/ui/item/Item.vue", () => ({
  default: {
    emits: ["click"],
    template: '<div data-testid="item" @click="$emit(\'click\', $event)"><slot /></div>',
  },
}));
vi.mock("@/components/ui/item/ItemActions.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/item/ItemMedia.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/item/ItemContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/item/ItemTitle.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/item/ItemDescription.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));

vi.mock("@/components/ui/avatar/Avatar.vue", () => ({
  default: { template: '<div data-testid="avatar"><slot /></div>' },
}));
vi.mock("@/components/ui/avatar/AvatarImage.vue", () => ({
  default: {
    props: ["src"],
    template: '<img data-testid="avatar-image" :src="src" :class="$attrs.class" />',
  },
}));
vi.mock("@/components/ui/avatar/AvatarFallback.vue", () => ({
  default: {
    template: '<span data-testid="avatar-fallback" :class="$attrs.class"><slot /></span>',
  },
}));

vi.mock("@/components/ui/button/Button.vue", () => ({
  default: {
    emits: ["click"],
    template: '<button data-testid="button" @click="$emit(\'click\', $event)"><slot /></button>',
  },
}));

vi.mock("@/components/ui/context-menu/ContextMenu.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/context-menu/ContextMenuTrigger.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/context-menu/ContextMenuContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/context-menu/ContextMenuSeparator.vue", () => ({
  default: { template: "<hr />" },
}));
vi.mock("@/components/ui/context-menu/ContextMenuItem.vue", () => ({
  default: {
    emits: ["click"],
    template: '<button data-testid="ctx-item" @click="$emit(\'click\')"><slot /></button>',
  },
}));

vi.mock("@/components/ui/dropdown-menu/DropdownMenu.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/dropdown-menu/DropdownMenuTrigger.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/dropdown-menu/DropdownMenuContent.vue", () => ({
  default: { template: "<div><slot /></div>" },
}));
vi.mock("@/components/ui/dropdown-menu/DropdownMenuSeparator.vue", () => ({
  default: { template: "<hr />" },
}));
vi.mock("@/components/ui/dropdown-menu/DropdownMenuItem.vue", () => ({
  default: {
    emits: ["click"],
    template: '<button data-testid="dd-item" @click="$emit(\'click\')"><slot /></button>',
  },
}));

vi.mock("lucide-vue-next", () => ({
  Image: { template: "<i />" },
  MoreHorizontal: { template: "<i />" },
}));

import FavoritesAvatarLocalHistoryItem from "../../../../src/views/Favorites/components/FavoritesAvatarLocalHistoryItem.vue";

function mountItem(props: { favorite?: Partial<AvatarHistoryEntry> } = {}) {
  return mount(FavoritesAvatarLocalHistoryItem, {
    props: {
      favorite: {
        id: "avtr_hist_1",
        name: "Local History Avatar",
        authorId: null,
        authorName: "Author",
        created_at: null,
        description: null,
        imageUrl: null,
        releaseStatus: null,
        thumbnailImageUrl: "https://example.com/history_256.png",
        updated_at: null,
        version: null,
        ...props.favorite,
      },
    },
  });
}

async function clickMenuItem(wrapper: ReturnType<typeof mountItem>, text: string) {
  const buttons = wrapper.findAll("button");
  const target = buttons.find((btn) => btn.text().includes(text));
  expect(target, `menu item not found: ${text}`).toBeTruthy();
  await target?.trigger("click");
}

describe("FavoritesAvatarLocalHistoryItem.vue", () => {
  beforeEach(() => {
    mocks.showFavoriteDialog.mockReset();
    mocks.showAvatarDialog.mockReset();
    mocks.selectAvatarWithConfirmation.mockReset();
    mocks.currentUser.currentAvatar = "";
  });

  it("opens avatar details when item is clicked", async () => {
    const wrapper = mountItem();

    await wrapper.get('[data-testid="item"]').trigger("click");

    expect(mocks.showAvatarDialog).toHaveBeenCalledWith("avtr_hist_1");
  });

  it("adds the unified hover classes on item", () => {
    const wrapper = mountItem();

    expect(wrapper.get('[data-testid="item"]').classes()).toEqual(expect.arrayContaining(["x-image-dim-hover", "hover:bg-muted", "x-hover-list"]));
  });

  it("uses rounded avatar shell and 128 thumbnail image", () => {
    const wrapper = mountItem();

    expect(wrapper.get('[data-testid="avatar"]').classes()).toEqual(expect.arrayContaining(["rounded-sm", "size-full"]));
    expect(wrapper.get('[data-testid="avatar-image"]').attributes("src")).toContain("history_128.png");
    expect(wrapper.get('[data-testid="avatar-fallback"]').classes()).toContain("rounded-sm");
  });

  it("shows fallback icon when thumbnail is missing", () => {
    const wrapper = mountItem({
      favorite: {
        id: "avtr_hist_no_thumb",
        name: "Charlie",
        thumbnailImageUrl: "",
      },
    });

    expect(wrapper.find('[data-testid="avatar-image"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="avatar-fallback"]').find("i").exists()).toBe(true);
  });

  it("runs select-avatar action from menu", async () => {
    const wrapper = mountItem();

    await clickMenuItem(wrapper, "view.favorite.select_avatar_tooltip");

    expect(mocks.selectAvatarWithConfirmation).toHaveBeenCalledWith("avtr_hist_1");
  });
});
