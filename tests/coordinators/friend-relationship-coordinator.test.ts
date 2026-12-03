import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userStore: {
    currentUser: { id: "usr_me" },
    userDialog: { visible: false, id: "", isFriend: true },
  },
  friendStore: {
    friendLog: new Map<string, { userId: string; displayName: string }>(),
    deleteFriend: vi.fn(),
  },
  removeFriendSearchIndex: vi.fn((..._args: unknown[]) => undefined),
  getFriendStatus: vi.fn((..._args: unknown[]) => new Promise(() => undefined)),
}));

vi.mock("../../src/plugins/i18n", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("../../src/services/database", () => ({ database: {} }));
vi.mock("../../src/services/config", () => ({ configRepository: {} }));
vi.mock("../../src/services/watch-state", () => ({ watchState: {} }));
vi.mock("../../src/shared/utils/user", () => ({ getNameColour: vi.fn() }));
vi.mock("../../src/api/friend", () => ({
  friendRequest: { getFriendStatus: (...args: unknown[]) => mocks.getFriendStatus(...args) },
}));
vi.mock("../../src/api/user", () => ({ userRequest: {} }));
vi.mock("../../src/coordinators/favorite-sync", () => ({ handleFavoriteDelete: vi.fn() }));
vi.mock("../../src/coordinators/search-index-coordinator", () => ({
  removeFriendSearchIndex: (...args: unknown[]) => mocks.removeFriendSearchIndex(...args),
  syncFriendSearchIndex: vi.fn(),
}));
vi.mock("../../src/stores/user", () => ({ useUserStore: () => mocks.userStore }));
vi.mock("../../src/stores/friend", () => ({ useFriendStore: () => mocks.friendStore }));
vi.mock("../../src/stores/settings/appearance", () => ({ useAppearanceSettingsStore: () => ({}) }));
vi.mock("../../src/stores/modal", () => ({ useModalStore: () => ({}) }));
vi.mock("../../src/stores/notification", () => ({ useNotificationStore: () => ({}) }));
vi.mock("../../src/stores/notification/friend-request-history", () => ({
  isFriendRequestType: vi.fn(),
  recordFriendRequest: vi.fn(),
}));
vi.mock("../../src/stores/notification/helpers", () => ({ isStoredNotification: vi.fn() }));
vi.mock("../../src/stores/shared-feed", () => ({ useSharedFeedStore: () => ({}) }));
vi.mock("../../src/stores/ui", () => ({ useUiStore: () => ({}) }));
vi.mock("pinia", () => ({ storeToRefs: () => ({ friendLogTable: { value: { data: [] } } }) }));

import { handleFriendDelete } from "../../src/coordinators/friend-relationship-coordinator";

const args = (userId: string) => ({ params: { userId } });

describe("handleFriendDelete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userStore.userDialog = { visible: false, id: "", isFriend: true };
    mocks.friendStore.friendLog = new Map([["usr_a", { userId: "usr_a", displayName: "A" }]]);
  });

  test("removes the friend even when no UserDialog is open", () => {
    handleFriendDelete(args("usr_a"));

    expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith("usr_a");
    expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith("usr_a");
    expect(mocks.getFriendStatus).toHaveBeenCalledWith({ userId: "usr_a", currentUserId: "usr_me" });
    expect(mocks.userStore.userDialog.isFriend).toBe(true);
  });

  test("removes the friend but leaves another user's open dialog untouched", () => {
    mocks.userStore.userDialog = { visible: true, id: "usr_b", isFriend: true };
    handleFriendDelete(args("usr_a"));

    expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith("usr_a");
    expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith("usr_a");
    expect(mocks.getFriendStatus).toHaveBeenCalled();
    expect(mocks.userStore.userDialog.isFriend).toBe(true);
  });

  test("removes the friend and marks the user's open dialog as not a friend", () => {
    mocks.userStore.userDialog = { visible: true, id: "usr_a", isFriend: true };
    handleFriendDelete(args("usr_a"));

    expect(mocks.friendStore.deleteFriend).toHaveBeenCalledWith("usr_a");
    expect(mocks.removeFriendSearchIndex).toHaveBeenCalledWith("usr_a");
    expect(mocks.getFriendStatus).toHaveBeenCalled();
    expect(mocks.userStore.userDialog.isFriend).toBe(false);
  });
});
