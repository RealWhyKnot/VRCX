<script setup lang="ts">
import Command from "@/components/ui/command/Command.vue";
import CommandGroup from "@/components/ui/command/CommandGroup.vue";
import CommandInput from "@/components/ui/command/CommandInput.vue";
import CommandItem from "@/components/ui/command/CommandItem.vue";
import CommandList from "@/components/ui/command/CommandList.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogDescription from "@/components/ui/dialog/DialogDescription.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { Globe, History, Image, Trash2, Users, X } from "lucide-vue-next";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useQuickSearchStore } from "../stores/quick-search";
import { useUserDisplay } from "../composables/use-user-display";

import QuickSearchSync from "./QuickSearchSync.vue";

const { userImage } = useUserDisplay();
const quickSearchStore = useQuickSearchStore();
const {
  isOpen,
  query,
  friendResults,
  ownAvatarResults,
  favoriteAvatarResults,
  ownWorldResults,
  favoriteWorldResults,
  ownGroupResults,
  joinedGroupResults,
  hasResults,
  historyResults,
} = storeToRefs(quickSearchStore);
const { selectResult, removeFromHistory, clearHistory } = quickSearchStore;
const { t } = useI18n();

const typeIcons = new Map<string, typeof Users>([
  ["friend", Users],
  ["avatar", Image],
  ["world", Globe],
  ["group", Users],
]);

function handleSelect(item: Parameters<typeof selectResult>[0]) {
  selectResult(item);
}
</script>

<template>
  <Dialog v-model:open="isOpen">
    <DialogContent class="overflow-hidden p-0 sm:max-w-2xl" :show-close-button="false">
      <DialogHeader class="sr-only">
        <DialogTitle>{{ t("side_panel.search_placeholder") }}</DialogTitle>
        <DialogDescription>{{ t("side_panel.search_placeholder") }}</DialogDescription>
      </DialogHeader>
      <Command highlight-on-hover>
        <QuickSearchSync />
        <CommandInput :placeholder="t('side_panel.search_placeholder')" />
        <CommandList class="max-h-[min(400px,50vh)] overflow-y-auto overflow-x-hidden">
          <template v-if="!query || query.length < 2">
            <CommandGroup v-if="historyResults.length > 0" :heading="t('side_panel.search_recent')">
              <CommandItem
                v-for="item in historyResults"
                :key="item.id"
                :value="'history ' + item.name + ' ' + item.id"
                class="gap-3"
                @select="handleSelect(item)"
              >
                <img
                  v-if="('ref' in item && item.ref) || item.imageUrl"
                  :src="'ref' in item && item.ref ? userImage(item.ref) : item.imageUrl"
                  :class="item.type === 'friend' ? 'rounded-full' : 'rounded'"
                  class="size-6 object-cover"
                  loading="lazy"
                />
                <component :is="typeIcons.get(item.type) || History" v-else class="size-4" />
                <span
                  class="flex-1 truncate [color:var(--user-colour,inherit)]"
                  :style="{ '--user-colour': 'ref' in item ? item.ref?.$userColour : undefined }"
                >
                  {{ item.name }}
                </span>
                <button
                  type="button"
                  class="cursor-pointer rounded-sm p-0.5 text-muted-foreground opacity-60 hover:opacity-100"
                  @pointerdown.stop
                  @click.stop="removeFromHistory(item.id)"
                >
                  <X class="size-3.5" />
                </button>
              </CommandItem>
              <CommandItem :value="'history-clear'" class="gap-3 text-muted-foreground" @select="clearHistory">
                <Trash2 class="size-4" />
                <span>{{ t("side_panel.search_clear_history") }}</span>
              </CommandItem>
            </CommandGroup>
            <CommandGroup :heading="t('side_panel.search_categories')">
              <CommandItem :value="'hint-friends'" disabled class="gap-3 opacity-70">
                <Users class="size-4" />
                <span class="flex-1">{{ t("side_panel.search_friends") }}</span>
                <span class="text-xs text-muted-foreground">{{ t("side_panel.search_scope_all") }}</span>
              </CommandItem>
              <CommandItem :value="'hint-avatars'" disabled class="gap-3 opacity-70">
                <Image class="size-4" />
                <span class="flex-1">{{ t("side_panel.search_avatars") }}</span>
                <span class="text-xs text-muted-foreground">{{ t("side_panel.search_scope_avatars") }}</span>
              </CommandItem>
              <CommandItem :value="'hint-worlds'" disabled class="gap-3 opacity-70">
                <Globe class="size-4" />
                <span class="flex-1">{{ t("side_panel.search_worlds") }}</span>
                <span class="text-xs text-muted-foreground">{{ t("side_panel.search_scope_worlds") }}</span>
              </CommandItem>
              <CommandItem :value="'hint-groups'" disabled class="gap-3 opacity-70">
                <Users class="size-4" />
                <span class="flex-1">{{ t("side_panel.search_groups") }}</span>
                <span class="text-xs text-muted-foreground">{{ t("side_panel.search_scope_joined") }}</span>
              </CommandItem>
            </CommandGroup>
          </template>

          <template v-else>
            <div v-if="!hasResults" class="py-6 text-center text-sm text-muted-foreground">
              {{ t("side_panel.search_no_results") }}
            </div>

            <CommandGroup v-if="friendResults.length > 0" :heading="t('side_panel.friends')">
              <CommandItem
                v-for="item in friendResults"
                :key="item.id"
                :value="[item.name, item.memo, item.note, item.id].filter(Boolean).join(' ')"
                class="gap-3"
                @select="handleSelect(item)"
              >
                <img v-if="item.ref" :src="userImage(item.ref)" class="size-6 rounded-full object-cover" loading="lazy" />
                <Users v-else class="size-4" />
                <div class="flex flex-col min-w-0">
                  <span class="truncate [color:var(--user-colour,inherit)]" :style="{ '--user-colour': item.ref?.$userColour }">
                    {{ item.name }}
                  </span>
                  <span v-if="item.matchedField !== 'name' && item.memo" class="truncate text-xs text-muted-foreground"> Memo: {{ item.memo }} </span>
                  <span v-if="item.matchedField !== 'name' && item.note" class="truncate text-xs text-muted-foreground"> Note: {{ item.note }} </span>
                </div>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="ownAvatarResults.length > 0" :heading="t('side_panel.search_own_avatars')">
              <CommandItem v-for="item in ownAvatarResults" :key="item.id" :value="item.name + ' own ' + item.id" class="gap-3" @select="handleSelect(item)">
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Image v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="favoriteAvatarResults.length > 0" :heading="t('side_panel.search_fav_avatars')">
              <CommandItem
                v-for="item in favoriteAvatarResults"
                :key="item.id"
                :value="item.name + ' fav ' + item.id"
                class="gap-3"
                @select="handleSelect(item)"
              >
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Image v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="ownWorldResults.length > 0" :heading="t('side_panel.search_own_worlds')">
              <CommandItem v-for="item in ownWorldResults" :key="item.id" :value="item.name + ' own ' + item.id" class="gap-3" @select="handleSelect(item)">
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Globe v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="favoriteWorldResults.length > 0" :heading="t('side_panel.search_fav_worlds')">
              <CommandItem
                v-for="item in favoriteWorldResults"
                :key="item.id"
                :value="item.name + ' fav ' + item.id"
                class="gap-3"
                @select="handleSelect(item)"
              >
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Globe v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="ownGroupResults.length > 0" :heading="t('side_panel.search_own_groups')">
              <CommandItem v-for="item in ownGroupResults" :key="item.id" :value="item.name + ' own ' + item.id" class="gap-3" @select="handleSelect(item)">
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Users v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>

            <CommandGroup v-if="joinedGroupResults.length > 0" :heading="t('side_panel.search_joined_groups')">
              <CommandItem
                v-for="item in joinedGroupResults"
                :key="item.id"
                :value="item.name + ' joined ' + item.id"
                class="gap-3"
                @select="handleSelect(item)"
              >
                <img v-if="item.imageUrl" :src="item.imageUrl" class="size-6 rounded object-cover" loading="lazy" />
                <Users v-else class="size-4" />
                <span class="truncate">{{ item.name }}</span>
              </CommandItem>
            </CommandGroup>
          </template>
        </CommandList>
      </Command>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
:deep([data-slot="command-input-wrapper"]) {
  height: 3rem;
  gap: 0.625rem;
}

:deep([data-slot="command-input"]) {
  font-size: 0.9375rem;
  height: 2.75rem;
}

:deep([data-slot="command-input-wrapper"] > .lucide-search) {
  width: 1.25rem;
  height: 1.25rem;
}

:deep([data-slot="command-item"]) {
  font-size: 0.9375rem;
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}

:deep([data-slot="command-group-heading"]) {
  font-size: 0.8125rem;
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}
</style>
