<template>
  <Dialog
    :open="setAvatarTagsDialog.visible"
    @update:open="
      (open) => {
        if (!open) closeSetAvatarTagsDialog();
      }
    "
  >
    <DialogContent class="x-dialog sm:max-w-195 h-[85vh] overflow-hidden flex flex-col gap-4">
      <DialogHeader class="shrink-0">
        <DialogTitle>{{ t("dialog.set_avatar_tags.header") }}</DialogTitle>
      </DialogHeader>

      <div v-if="setAvatarTagsDialog.visible" class="flex flex-1 min-h-0 flex-col">
        <div class="flex shrink-0 flex-col gap-2">
          <span class="text-sm font-medium">{{ t("dialog.set_avatar_tags.content_tags") }}</span>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            <label v-for="tag in CONTENT_TAGS" :key="tag" class="inline-flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox :model-value="selectedContentTags.includes(tag)" @update:model-value="(checked) => toggleContentTag(tag, checked)" />
              <span>{{ getTagLabel(tag) }}</span>
            </label>
          </div>
          <Input v-model="customTagsInput" :placeholder="t('dialog.set_avatar_tags.custom_tags_placeholder')" />
        </div>

        <Separator class="my-3 shrink-0" />

        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <Input v-model="searchQuery" class="h-8 flex-1 min-w-40" :placeholder="t('dialog.set_avatar_tags.search_placeholder')" />
          <Select v-model="releaseStatusFilter">
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t("dialog.set_avatar_tags.filter_all_status") }}</SelectItem>
              <SelectItem value="public">{{ t("dialog.set_avatar_tags.filter_public") }}</SelectItem>
              <SelectItem value="private">{{ t("dialog.set_avatar_tags.filter_private") }}</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="tagFilter">
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t("dialog.set_avatar_tags.filter_all_tags") }}</SelectItem>
              <SelectItem value="untagged">{{ t("dialog.set_avatar_tags.filter_untagged") }}</SelectItem>
              <SelectItem value="tagged">{{ t("dialog.set_avatar_tags.filter_tagged") }}</SelectItem>
              <SelectItem v-for="tag in availableTags" :key="tag" :value="tag">
                {{ getTagLabel(tag) }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="sortBy">
            <SelectTrigger size="sm">
              <ArrowUpDown class="text-muted-foreground" />
              <span class="text-muted-foreground">{{ t("dialog.set_avatar_tags.sort_by") }}</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">{{ t("dialog.set_avatar_tags.sort_by_name") }}</SelectItem>
              <SelectItem value="update">{{ t("dialog.set_avatar_tags.sort_by_update") }}</SelectItem>
              <SelectItem value="createdAt">{{ t("dialog.set_avatar_tags.sort_by_uploaded") }}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="flex shrink-0 items-center gap-2 mt-2 text-sm">
          <Button size="sm" variant="outline" :disabled="!visibleAvatars.length" @click="toggleSelectVisible">
            {{ allVisibleSelected ? t("dialog.set_avatar_tags.select_none") : t("dialog.set_avatar_tags.select_all") }}
          </Button>
          <span class="text-muted-foreground">
            {{
              t("dialog.set_avatar_tags.selected_count", {
                selected: selectedAvatarIds.size,
                total: ownAvatars.length,
              })
            }}
          </span>
          <template v-if="saving">
            <Spinner class="ml-auto" />
            <span>{{ saveProgress }} / {{ saveTotal }}</span>
          </template>
          <Spinner v-else-if="loading" class="ml-auto" />
        </div>

        <div class="grid flex-1 min-h-0 grid-cols-2 content-start gap-1 mt-2 overflow-y-auto">
          <div
            v-for="avatar in visibleAvatars"
            :key="avatar.id"
            :class="[
              'flex items-center gap-2.5 p-1.5 rounded-md text-[13px] cursor-pointer hover:bg-accent/50',
              selectedAvatarIds.has(avatar.id) && 'bg-accent',
            ]"
            @click="toggleAvatarSelection(avatar.id)"
          >
            <Checkbox :model-value="selectedAvatarIds.has(avatar.id)" class="pointer-events-none" />
            <Avatar class="size-9 flex-none">
              <AvatarImage v-if="avatar.thumbnailImageUrl" :src="avatar.thumbnailImageUrl" class="object-cover" />
              <AvatarFallback>
                <Image class="size-4 text-muted-foreground" />
              </AvatarFallback>
            </Avatar>
            <div class="flex-1 overflow-hidden">
              <span class="block truncate font-medium leading-4.5" v-text="avatar.name"></span>
              <span class="block truncate text-xs text-muted-foreground" v-text="avatar.releaseStatus"></span>
              <div v-if="getContentTags(avatar).length" class="flex flex-wrap gap-1 mt-0.5">
                <Badge v-for="tag in getContentTags(avatar)" :key="tag" variant="secondary" class="px-1.5 py-0 text-[11px]">
                  {{ getTagLabel(tag) }}
                </Badge>
              </div>
            </div>
            <Button size="icon-sm" variant="ghost" class="rounded-full" :aria-label="avatar.name" @click.stop="showAvatarDialog(avatar.id)">
              <ExternalLink />
            </Button>
          </div>
          <div v-if="!visibleAvatars.length" class="col-span-2 flex items-center justify-center">
            <DataTableEmpty :type="ownAvatars.length ? 'nomatch' : 'nodata'" />
          </div>
        </div>
      </div>

      <DialogFooter class="shrink-0">
        <Button variant="secondary" class="mr-2" @click="closeSetAvatarTagsDialog">{{ t("dialog.set_avatar_tags.cancel") }}</Button>
        <Button :disabled="saving || !pendingAvatars.length" @click="saveSetAvatarTagsDialog">
          {{ t("dialog.set_avatar_tags.save_count", { count: pendingAvatars.length }) }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

import { ArrowUpDown, ExternalLink, Image } from "lucide-vue-next";
import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import Checkbox from "@/components/ui/checkbox/Checkbox.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogFooter from "@/components/ui/dialog/DialogFooter.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import Input from "@/components/ui/input/Input.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Separator from "@/components/ui/separator/Separator.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";

import { avatarRequest } from "../../../api/avatar";
import { processBulk } from "../../../services/request";
import { compareByCreatedAt, compareByName, compareByUpdatedAt } from "../../../shared/utils/compare";
import type { AvatarRef } from "../../../shared/utils/avatar-transforms";
import { useAvatarStore } from "../../../stores/avatar";
import { hasStatus, logError } from "../../../stores/notification/errors";
import { useUserStore } from "../../../stores/user";
import { applyAvatar, removeAvatarFromCache, showAvatarDialog } from "../../../coordinators/avatar-coordinator";

type SetAvatarTagsDialogState = {
  visible: boolean;
  avatarId: string;
};

const CONTENT_TAGS = ["content_horror", "content_gore", "content_violence", "content_adult", "content_sex"] as const;

const getSortComparator = (key: string): ((a: unknown, b: unknown) => number) => {
  switch (key) {
    case "update":
      return compareByUpdatedAt;
    case "createdAt":
      return compareByCreatedAt;
    default:
      return compareByName;
  }
};

const props = defineProps<{
  setAvatarTagsDialog: SetAvatarTagsDialogState;
}>();

const emit = defineEmits<{
  "update:setAvatarTagsDialog": [value: SetAvatarTagsDialogState];
}>();

const { t } = useI18n();
const { cachedAvatars } = useAvatarStore();
const { currentUser } = storeToRefs(useUserStore());

const ownAvatars = ref<AvatarRef[]>([]);
const selectedAvatarIds = ref(new Set<string>());
const selectedContentTags = ref<string[]>([]);
const customTagsInput = ref("");
const searchQuery = ref("");
const releaseStatusFilter = ref("all");
const tagFilter = ref("all");
const sortBy = ref("name");
const loading = ref(false);
const saving = ref(false);
const saveProgress = ref(0);
const saveTotal = ref(0);
let fetchToken = 0;

watch(
  () => props.setAvatarTagsDialog.visible,
  (isVisible) => {
    if (isVisible) {
      initDialog();
    }
  },
  { immediate: true }
);

function initDialog() {
  const { avatarId } = props.setAvatarTagsDialog;
  ownAvatars.value = getCachedOwnAvatars();
  selectedAvatarIds.value = new Set(avatarId ? [avatarId] : []);
  searchQuery.value = "";
  releaseStatusFilter.value = "all";
  tagFilter.value = "all";
  saveProgress.value = 0;

  const tags = getContentTags(cachedAvatars.get(avatarId));
  selectedContentTags.value = tags.filter((tag) => CONTENT_TAGS.some((contentTag) => contentTag === tag));
  customTagsInput.value = tags
    .filter((tag) => !CONTENT_TAGS.some((contentTag) => contentTag === tag))
    .map(stripContentPrefix)
    .join(", ");

  fetchOwnAvatars();
}

function getCachedOwnAvatars(): AvatarRef[] {
  return [...cachedAvatars.values()].filter((avatarRef) => avatarRef.authorId === currentUser.value.id);
}

function fetchOwnAvatars() {
  const token = ++fetchToken;
  const fetchedIds = new Set<string>();
  loading.value = true;
  void processBulk({
    fn: (params) => avatarRequest.getAvatars(params),
    N: -1,
    params: {
      n: 50,
      offset: 0,
      sort: "updated",
      order: "descending",
      releaseStatus: "all",
      user: "me",
    } satisfies Parameters<typeof avatarRequest.getAvatars>[0],
    handle: (args) => {
      for (const json of args.json) {
        fetchedIds.add(applyAvatar(json).id);
      }
    },
    done: (isSuccess) => {
      if (token !== fetchToken) {
        return;
      }
      if (isSuccess) {
        for (const avatarRef of getCachedOwnAvatars()) {
          if (!fetchedIds.has(avatarRef.id)) {
            removeDeletedAvatar(avatarRef.id);
          }
        }
      }
      ownAvatars.value = getCachedOwnAvatars();
      loading.value = false;
    },
  }).catch(logError);
}

function deselectAvatar(avatarId: string) {
  const ids = new Set(selectedAvatarIds.value);
  ids.delete(avatarId);
  selectedAvatarIds.value = ids;
}

function removeDeletedAvatar(avatarId: string) {
  removeAvatarFromCache(avatarId);
  ownAvatars.value = ownAvatars.value.filter((avatar) => avatar.id !== avatarId);
  deselectAvatar(avatarId);
}

function getContentTags(avatar: { tags?: string[] } | undefined): string[] {
  return (avatar?.tags ?? []).filter((tag) => tag.startsWith("content_"));
}

function stripContentPrefix(tag: string): string {
  return tag.replace(/^content_/, "");
}

function getTagLabel(tag: string): string {
  switch (tag) {
    case "content_horror":
      return t("dialog.set_avatar_tags.content_horror");
    case "content_gore":
      return t("dialog.set_avatar_tags.content_gore");
    case "content_violence":
      return t("dialog.set_avatar_tags.content_violence");
    case "content_adult":
      return t("dialog.set_avatar_tags.content_adult");
    case "content_sex":
      return t("dialog.set_avatar_tags.content_sex");
    default:
      return stripContentPrefix(tag);
  }
}

const targetContentTags = computed(() => {
  const customTags = customTagsInput.value
    .split(",")
    .map((tag) => stripContentPrefix(tag.trim()))
    .filter(Boolean)
    .map((tag) => `content_${tag}`);
  return [...new Set([...selectedContentTags.value, ...customTags])];
});

const availableTags = computed(() => {
  const tags = new Set<string>(CONTENT_TAGS);
  for (const avatar of ownAvatars.value) {
    for (const tag of getContentTags(avatar)) {
      tags.add(tag);
    }
  }
  return [...tags];
});

const visibleAvatars = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  const avatars = ownAvatars.value.filter((avatar) => {
    if (query && !(avatar.name || "").toLowerCase().includes(query)) {
      return false;
    }
    if (releaseStatusFilter.value !== "all" && avatar.releaseStatus !== releaseStatusFilter.value) {
      return false;
    }
    const tags = getContentTags(avatar);
    switch (tagFilter.value) {
      case "all":
        return true;
      case "untagged":
        return tags.length === 0;
      case "tagged":
        return tags.length > 0;
      default:
        return tags.includes(tagFilter.value);
    }
  });
  return avatars.sort(getSortComparator(sortBy.value));
});

const allVisibleSelected = computed(() => visibleAvatars.value.length > 0 && visibleAvatars.value.every((avatar) => selectedAvatarIds.value.has(avatar.id)));

const pendingAvatars = computed(() => {
  const target = targetContentTags.value;
  return ownAvatars.value.filter((avatar) => {
    if (!selectedAvatarIds.value.has(avatar.id)) {
      return false;
    }
    const current = getContentTags(avatar);
    return current.length !== target.length || !target.every((tag) => current.includes(tag));
  });
});

function toggleContentTag(tag: string, checked: boolean | "indeterminate") {
  const tags = selectedContentTags.value.filter((selected) => selected !== tag);
  if (checked === true) {
    tags.push(tag);
  }
  selectedContentTags.value = tags;
}

function toggleAvatarSelection(avatarId: string) {
  const ids = new Set(selectedAvatarIds.value);
  if (ids.has(avatarId)) {
    ids.delete(avatarId);
  } else {
    ids.add(avatarId);
  }
  selectedAvatarIds.value = ids;
}

function toggleSelectVisible() {
  const ids = new Set(selectedAvatarIds.value);
  const shouldDeselect = allVisibleSelected.value;
  for (const avatar of visibleAvatars.value) {
    if (shouldDeselect) {
      ids.delete(avatar.id);
    } else {
      ids.add(avatar.id);
    }
  }
  selectedAvatarIds.value = ids;
}

function closeSetAvatarTagsDialog() {
  emit("update:setAvatarTagsDialog", {
    ...props.setAvatarTagsDialog,
    visible: false,
  });
}

async function saveSetAvatarTagsDialog() {
  if (saving.value) {
    return;
  }
  const avatars = pendingAvatars.value.slice();
  const target = targetContentTags.value;
  let skipped = 0;
  saving.value = true;
  saveProgress.value = 0;
  saveTotal.value = avatars.length;
  try {
    for (const avatar of avatars) {
      if (!props.setAvatarTagsDialog.visible) {
        return;
      }
      const tags = [...target, ...avatar.tags.filter((tag) => !tag.startsWith("content_"))];
      try {
        const args = await avatarRequest.saveAvatar({ id: avatar.id, tags });
        applyAvatar(args.json);
        deselectAvatar(avatar.id);
      } catch (err) {
        if (!hasStatus(err, 404)) {
          throw err;
        }
        console.warn("Skipping deleted avatar", avatar.id);
        removeDeletedAvatar(avatar.id);
        skipped++;
      }
      saveProgress.value++;
    }
    if (skipped) {
      toast.warning(t("dialog.set_avatar_tags.skipped_deleted", { count: skipped }));
    }
    toast.success(t("dialog.set_avatar_tags.save_complete", { count: saveProgress.value - skipped }));
  } catch (err) {
    console.error(err);
    toast.error(t("dialog.set_avatar_tags.save_paused"));
  } finally {
    saving.value = false;
  }
}
</script>
