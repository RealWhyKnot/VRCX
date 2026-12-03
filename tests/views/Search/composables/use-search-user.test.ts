import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import type { SearchUsers } from "vrchat";

type SearchUserParams = NonNullable<SearchUsers["query"]> & { n: number; offset: number };

const mockSearchText = ref("");
const mockMoreSearchUser = vi.fn<(go: number | null, params: SearchUserParams, isCurrent: () => boolean) => Promise<void>>(() => Promise.resolve());

vi.mock("pinia", () => ({
  storeToRefs: (store: unknown) => store,
}));

vi.mock("../../../../src/stores/search", () => ({
  useSearchStore: () => ({
    searchText: mockSearchText,
    moreSearchUser: mockMoreSearchUser,
  }),
}));

import { useSearchUser } from "../../../../src/views/Search/composables/use-search-user";

describe("useSearchUser", () => {
  beforeEach(() => {
    mockSearchText.value = "";
    mockMoreSearchUser.mockReset();
    mockMoreSearchUser.mockResolvedValue(undefined);
  });

  it("passes page direction into handleMoreSearchUser", async () => {
    const api = useSearchUser();
    api.searchUserParams.value = {
      n: 10,
      offset: 10,
      search: "Alice",
      customFields: "displayName",
      sort: "relevance",
    };

    await api.handleMoreSearchUser(-1);

    expect(mockMoreSearchUser).toHaveBeenCalledWith(-1, api.searchUserParams.value, expect.any(Function));
  });

  it("clears loading when the request fails", async () => {
    const failure = new Error("network");
    mockMoreSearchUser.mockRejectedValueOnce(failure);
    const api = useSearchUser();

    await expect(api.handleMoreSearchUser()).rejects.toBe(failure);

    expect(api.isSearchUserLoading.value).toBe(false);
  });

  it("marks older requests stale and keeps loading until the newest settles", async () => {
    const older = Promise.withResolvers<undefined>();
    const newer = Promise.withResolvers<undefined>();
    const checks: (() => boolean)[] = [];
    mockMoreSearchUser
      .mockImplementationOnce((_go, _params, isCurrent) => {
        checks.push(isCurrent);
        return older.promise;
      })
      .mockImplementationOnce((_go, _params, isCurrent) => {
        checks.push(isCurrent);
        return newer.promise;
      });
    const api = useSearchUser();

    const first = api.handleMoreSearchUser(1);
    const second = api.handleMoreSearchUser(1);
    older.resolve(undefined);
    await first;

    expect(checks.map((check) => check())).toEqual([false, true]);
    expect(api.isSearchUserLoading.value).toBe(true);
    newer.resolve(undefined);
    await second;
    expect(api.isSearchUserLoading.value).toBe(false);
  });
});
