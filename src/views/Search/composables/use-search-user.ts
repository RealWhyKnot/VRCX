import { ref } from "vue";
import { storeToRefs } from "pinia";
import type { SearchUsers } from "vrchat";

import { useSearchStore } from "../../../stores/search";
import { createLatestRequestGuard } from "../../../shared/utils/async-sequence";

type SearchUserParams = NonNullable<SearchUsers["query"]> & { n: number; offset: number };

function createDefaultSearchUserParams(): SearchUserParams {
  return {
    n: 60,
    offset: 0,
    search: "",
    customFields: "displayName",
    sort: "relevance",
  };
}

export function useSearchUser() {
  const { searchText } = storeToRefs(useSearchStore());
  const { moreSearchUser } = useSearchStore();

  const searchUserParams = ref<SearchUserParams>(createDefaultSearchUserParams());
  const searchUserSortByLastLoggedIn = ref(false);
  const isSearchUserLoading = ref(false);
  const searchGuard = createLatestRequestGuard();

  function setSearchUserLoading(isLoading: boolean) {
    isSearchUserLoading.value = isLoading;
  }

  async function searchUser() {
    searchUserParams.value = {
      ...createDefaultSearchUserParams(),
      search: searchText.value,
      sort: searchUserSortByLastLoggedIn.value ? "last_login" : "relevance",
    };
    await handleMoreSearchUser();
  }

  async function handleMoreSearchUser(go: number | null = null) {
    await searchGuard.runLatest(setSearchUserLoading, (isCurrent) => moreSearchUser(go, searchUserParams.value, isCurrent));
  }

  function clearUserSearch() {
    searchUserParams.value = createDefaultSearchUserParams();
  }

  return {
    searchUserParams,
    searchUserSortByLastLoggedIn,
    isSearchUserLoading,
    searchUser,
    handleMoreSearchUser,
    clearUserSearch,
  };
}
