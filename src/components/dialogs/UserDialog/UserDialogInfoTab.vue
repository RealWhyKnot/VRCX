<template>
  <template v-if="isFriendOnline(userDialog.friend) || currentUser.id === userDialog.id">
    <div class="flex flex-col gap-2.5 mb-2.5">
      <div class="rounded-xl bg-(--profile-card) p-3">
        <div class="flex items-center justify-between mb-2 pb-1 border-b border-muted-foreground/20">
          <span
            class="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-subtext,inherit)]"
            :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
          >
            {{ t("dialog.user.info.current_instance") }}
          </span>
          <span v-if="isRealInstance(userDialog.$location.tag)">
            <InstanceActionBar
              class="mb-1"
              :show-buttons="true"
              :button-style="{ color: userDialog.theme.iconColor }"
              :show-instance-info="false"
              :location="userDialog.$location.tag ?? ''"
              :shortname="userDialog.$location.shortName ?? ''"
              :currentlocation="lastLocation.location"
              :instance="userDialog.instance.ref"
              :friendcount="userDialog.instance.friendCount"
              :refresh-tooltip="t('dialog.user.info.refresh_instance_info')"
              :on-refresh="() => refreshInstancePlayerCount(userDialog.$location.tag ?? '')"
            />
          </span>
        </div>
        <div v-if="userDialog.$location.isOffline">
          <span class="text-sm text-muted-foreground">{{ t("location.offline") }}</span>
        </div>
        <div v-if="userDialog.$location.isPrivate">
          <span class="text-sm text-muted-foreground">{{ t("location.private") }}</span>
        </div>
        <div class="flex flex-col">
          <div v-if="isRealInstance(userDialog.$location.tag)" class="flex items-start gap-1.5 justify-between">
            <div class="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
              <span
                class="text-md text-foreground cursor-pointer block truncate"
                :title="userDialog.instance?.ref?.world?.name || userDialog.$location.worldId"
                @click="showWorldDialog(userDialog.$location.tag ?? '')"
                >{{ userDialog.instance?.ref?.world?.name || userDialog.$location.worldId }}</span
              >
              <div class="flex min-w-0 flex-wrap items-start gap-1.5">
                <LocationWorld
                  class="text-sm inline-flex min-w-0 w-fit max-w-full border-muted-foreground/30"
                  :locationobject="userDialog.$location"
                  :currentuserid="currentUser.id"
                />
                <InstanceActionBar
                  class="text-sm inline-flex max-w-full shrink-0 border-muted-foreground/30"
                  :show-buttons="false"
                  :show-instance-info="true"
                  :location="userDialog.$location.tag ?? ''"
                  :shortname="userDialog.$location.shortName ?? ''"
                  :currentlocation="lastLocation.location"
                  :instance="userDialog.instance.ref"
                  :friendcount="userDialog.instance.friendCount"
                  :refresh-tooltip="t('dialog.user.info.refresh_instance_info')"
                  :on-refresh="() => refreshInstancePlayerCount(userDialog.$location.tag ?? '')"
                />
              </div>
            </div>
            <img
              v-if="!userDialog.loading"
              :src="userDialog.instance?.ref?.world?.thumbnailImageUrl"
              class="cursor-pointer w-[80px] h-[60px] rounded-[var(--radius-xl)]"
              loading="lazy"
              @click="showFullscreenImageDialog(userDialog.instance?.ref?.world?.imageUrl ?? '')"
            />
          </div>
          <InstancePeople
            v-if="isRealInstance(userDialog.$location.tag)"
            class="mt-1.5 mb-1"
            :location="userDialog.$location.tag ?? ''"
            :instance="userDialog.instance.ref"
          />
          <div class="flex flex-wrap items-start flex-1 max-h-[150px] overflow-auto">
            <div
              v-if="userDialog.$location.userId"
              class="box-border flex items-center p-1.5 text-[13px] cursor-pointer w-[167px] hover:rounded-[25px_5px_5px_25px]"
              @click="showUserDialog(userDialog.$location.userId)"
            >
              <template v-if="userDialog.$location.user">
                <div class="relative inline-block flex-none size-9 mr-2.5" :class="userStatusClass(userDialog.$location.user)">
                  <Avatar class="size-9">
                    <AvatarImage :src="userImage(userDialog.$location.user, true)" class="object-cover" />
                    <AvatarFallback>
                      <User class="size-4 text-muted-foreground" />
                    </AvatarFallback>
                  </Avatar>
                  <IconFrame :icon-frame="userDialog.$location.user.iconFrame ?? ''" />
                </div>
                <div class="flex-1 overflow-hidden">
                  <span
                    class="block truncate font-medium leading-[18px] text-[var(--user-colour,inherit)]"
                    :style="{ '--user-colour': userDialog.$location.user.$userColour }"
                    v-text="userDialog.$location.user.displayName || userDialog.$location.userId"
                  ></span>
                  <span class="block truncate text-xs">{{ t("dialog.user.info.instance_creator") }}</span>
                </div>
              </template>
              <span v-else v-text="userDialog.$location.userId"></span>
            </div>
            <div
              v-for="user in userDialog.users"
              :key="user.id"
              class="box-border flex items-center p-1.5 text-[13px] cursor-pointer w-[167px] hover:rounded-[25px_5px_5px_25px]"
              @click="showUserDialog(user.id)"
            >
              <div class="relative inline-block flex-none size-9 mr-2.5" :class="userStatusClass(user)">
                <Avatar class="size-9">
                  <AvatarImage :src="userImage(user, true)" class="object-cover" />
                  <AvatarFallback>
                    <User class="size-4 text-muted-foreground" />
                  </AvatarFallback>
                </Avatar>
                <IconFrame :icon-frame="user.iconFrame ?? ''" />
              </div>
              <div class="flex-1 overflow-hidden">
                <span
                  class="block truncate font-medium leading-[18px] text-[var(--user-colour,inherit)]"
                  :style="{ '--user-colour': user.$userColour }"
                  v-text="user.displayName || user.id"
                ></span>
                <span v-if="user.location === 'traveling'" class="block truncate text-xs">
                  <Spinner class="inline-block mr-1" />
                  <Timer :epoch="user.$travelingToTime" />
                </span>
                <span v-else class="block truncate text-xs">
                  <Timer :epoch="user.$location_at" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </template>

  <div class="@container">
    <div class="grid gap-2.5 grid-cols-1 @[560px]:grid-cols-[minmax(0,1fr)_230px] [align-items:start]">
      <div class="flex flex-col gap-2.5">
        <div class="rounded-xl bg-(--profile-card) p-3">
          <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
            <span
              class="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-subtext,inherit)]"
              :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
            >
              {{ t("dialog.user.info.bio") }}
            </span>
            <div class="flex items-center gap-1">
              <Button
                v-if="translationApi && userDialog.publicProfileRef?.bio"
                class="size-6"
                size="icon-sm"
                variant="ghost"
                :aria-label="t('dialog.user.actions.translate_bio')"
                @click="translateBio"
              >
                <Spinner v-if="translateLoading" class="size-3" />
                <Languages v-else class="h-3 w-3 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
              </Button>
              <Button
                v-if="userDialog.id === currentUser.id"
                class="size-6"
                size="icon-sm"
                variant="ghost"
                :aria-label="t('dialog.user.actions.edit_profile')"
                @click="showEditProfileDialog()"
              >
                <Pencil class="h-3 w-3 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
              </Button>
            </div>
          </div>
          <pre class="text-xs font-[inherit] whitespace-pre-wrap wrap-anywhere max-h-[210px] overflow-y-auto">{{
            bioCache.translated || replaceBioSymbols(userDialog.publicProfileRef?.bio) || "\u2014"
          }}</pre>
          <div v-if="userDialog.publicProfileRef?.bioLinks && userDialog.publicProfileRef?.bioLinks.length" class="flex flex-wrap items-center gap-1.5 mt-2">
            <TooltipWrapper v-for="(link, index) in userDialog.publicProfileRef?.bioLinks" :key="index">
              <template #content>
                <span v-text="link"></span>
              </template>
              <img :src="getFaviconUrl(link)" class="size-4 align-middle cursor-pointer" loading="lazy" @click.stop="openExternalLink(link)" />
            </TooltipWrapper>
          </div>
        </div>

        <div v-if="!hideUserNotes" class="rounded-xl bg-(--profile-card) p-3 cursor-pointer" @click="isEditNoteAndMemoDialogVisible = true">
          <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
            <span
              class="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-subtext,inherit)]"
              :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
            >
              {{ t("dialog.user.info.note") }}
            </span>
            <Button class="size-6" size="icon-sm" variant="ghost" :aria-label="t('dialog.user.actions.edit_note_memo')">
              <Pencil class="h-3 w-3 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
            </Button>
          </div>
          <pre v-if="userDialog.note" class="text-xs font-[inherit] whitespace-pre-wrap wrap-anywhere max-h-[210px] overflow-y-auto">{{ userDialog.note }}</pre>
          <pre v-else class="text-xs font-[inherit] text-muted-foreground">&mdash;</pre>
        </div>

        <div v-if="!hideUserMemos" class="rounded-xl bg-(--profile-card) p-3 cursor-pointer" @click="isEditNoteAndMemoDialogVisible = true">
          <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
            <span
              class="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-subtext,inherit)]"
              :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
            >
              {{ t("dialog.user.info.memo") }}
            </span>
            <Button class="size-6" size="icon-sm" variant="ghost" :aria-label="t('dialog.user.actions.edit_note_memo')">
              <Pencil class="h-3 w-3 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
            </Button>
          </div>
          <pre v-if="userDialog.memo" class="text-xs font-[inherit] whitespace-pre-wrap wrap-anywhere max-h-[210px] overflow-y-auto">{{ userDialog.memo }}</pre>
          <pre v-else class="text-xs font-[inherit] text-muted-foreground">&mdash;</pre>
        </div>
      </div>

      <div class="flex flex-col gap-2.5">
        <div class="rounded-xl bg-(--profile-card) p-3">
          <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
            <span
              class="text-[10px] font-bold uppercase tracking-wide text-[var(--theme-subtext,inherit)]"
              :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
            >
              {{ t("dialog.user.info.vrcx_info") }}
              <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                <TooltipWrapper side="right" :content="t('dialog.user.info.vrcx_info_tooltip')">
                  <Info class="h-3 w-3 shrink-0 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
                </TooltipWrapper>
              </span>
            </span>
          </div>
          <div class="flex flex-col gap-1.5">
            <TooltipWrapper
              side="right"
              :content="formatDateFilter(userOnlineForTimestamp(userDialog), 'long')"
              :disabled="!userOnlineForTimestamp(userDialog)"
            >
              <template #content>
                <span>{{ formatDateFilter(userOnlineForTimestamp(userDialog), "long") }}</span>
              </template>
              <div class="flex justify-between items-start gap-2 text-xs">
                <span class="text-muted-foreground shrink-0">
                  {{ userDialog.ref.state === "online" && userDialog.ref.$online_for ? t("dialog.user.info.online_for") : t("dialog.user.info.offline_for") }}
                </span>
                <span class="text-right text-muted-foreground">{{ timeAgo(userOnlineForTimestamp(userDialog)) }}</span>
              </div>
            </TooltipWrapper>

            <template v-if="currentUser.id !== userDialog.id">
              <TooltipWrapper side="right" :disabled="!userDialog.lastSeen" :content="formatDateFilter(userDialog.lastSeen, 'long')">
                <div class="flex justify-between items-start gap-2 text-xs">
                  <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.last_seen") }}</span>
                  <span class="text-right text-muted-foreground">{{ timeAgo(userDialog.lastSeen) }}</span>
                </div>
              </TooltipWrapper>
              <TooltipWrapper side="right" :disabled="userDialog.dateFriendedInfo.length === 0">
                <template #content>
                  <template v-if="userDialog.dateFriendedInfo.length === 1">
                    {{ formatDateFilter(userDialog.dateFriended, "long") }}
                  </template>
                  <template v-else>
                    <template v-for="friendedInfo in userDialog.dateFriendedInfo" :key="friendedInfo.type ?? ''">
                      <span>{{ friendedInfo.type }}: {{ formatDateFilter(friendedInfo.created_at, "long") }}</span
                      ><br />
                    </template>
                  </template>
                </template>
                <div class="flex justify-between items-start gap-2 text-xs">
                  <span class="text-muted-foreground shrink-0">
                    {{ userDialog.unFriended ? t("dialog.user.info.unfriended") : t("dialog.user.info.friended") }}
                  </span>
                  <span class="text-right text-muted-foreground">{{ timeAgo(userDialog.dateFriended) }}</span>
                </div>
              </TooltipWrapper>
              <UserDialogHistoryRows :first-met="userDialog.firstMet" :sightings="userDialog.sightings" :trust-history="userDialog.trustHistory" />
              <TooltipWrapper side="right" :content="timeToText(userDialog.timeSpent, true)" :disabled="!userDialog.timeSpent">
                <div class="flex justify-between items-start gap-2 text-xs">
                  <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.time_together") }}</span>
                  <span class="text-right text-muted-foreground">{{ timeAgo(Date.now() - userDialog.timeSpent) }}</span>
                </div>
              </TooltipWrapper>
              <TooltipWrapper side="right" :content="t('dialog.user.info.open_previous_instance')">
                <div
                  class="flex justify-between items-start gap-2 text-xs cursor-pointer hover:text-foreground"
                  @click="showPreviousInstancesListDialog(userDialog.ref)"
                >
                  <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.join_count") }}</span>
                  <span class="text-right text-muted-foreground">{{ userDialog.joinCount || "\u2014" }}</span>
                </div>
              </TooltipWrapper>
            </template>
            <template v-else>
              <TooltipWrapper side="right" :content="t('dialog.user.info.open_previous_instance')">
                <div
                  class="flex justify-between items-start gap-2 text-xs cursor-pointer hover:text-foreground"
                  @click="showPreviousInstancesListDialog(userDialog.ref)"
                >
                  <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.play_time") }}</span>
                  <span class="text-right text-muted-foreground">{{ timeAgo(Date.now() - userDialog.timeSpent) }}</span>
                </div>
              </TooltipWrapper>
            </template>
          </div>
        </div>

        <div class="rounded-xl bg-(--profile-card) p-3">
          <div
            class="text-[10px] font-bold uppercase tracking-wide mb-2 pb-2 border-b border-muted-foreground/20 text-[var(--theme-subtext,inherit)]"
            :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
          >
            {{ t("dialog.user.info.header") }}
          </div>
          <div class="flex flex-col gap-1.5">
            <TooltipWrapper side="right">
              <template #content>
                <span>{{ t("dialog.user.info.last_login") }} {{ formatDateFilter(userDialog.ref.last_login, "long") }}</span>
                <br />
                <span>{{ t("dialog.user.info.last_activity") }} {{ formatDateFilter(userDialog.ref.last_activity, "long") }}</span>
              </template>
              <div class="flex justify-between items-start gap-2 text-xs">
                <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.last_activity") }}</span>
                <span class="text-right text-muted-foreground">
                  {{ timeAgo(userDialog.ref.last_activity) }}
                </span>
              </div>
            </TooltipWrapper>

            <TooltipWrapper side="right" :content="formatDateFilter(userDialog.ref.date_joined, 'date')" :disabled="!userDialog.ref.date_joined">
              <div class="flex justify-between items-start gap-2 text-xs">
                <span class="text-muted-foreground shrink-0">{{ t("dialog.user.info.date_joined") }}</span>
                <span class="text-right text-muted-foreground" v-text="timeAgo(userDialog.ref.date_joined)"></span>
              </div>
            </TooltipWrapper>

            <template v-if="currentUser.id === userDialog.id">
              <TooltipWrapper side="right">
                <template #content>
                  <span>{{ t("view.profile.profile.refresh") }}</span>
                </template>
                <div class="flex justify-between items-start gap-2 text-xs cursor-pointer hover:text-foreground" @click="getVRChatCredits()">
                  <span class="text-muted-foreground shrink-0">{{ t("view.profile.profile.vrchat_credits") }}</span>
                  <span class="text-right text-muted-foreground">{{ currentUserCredits ?? t("view.profile.profile.refresh") }}</span>
                </div>
              </TooltipWrapper>
            </template>

            <div v-if="currentUser.id !== userDialog.id" class="flex justify-between items-center text-xs">
              <span class="text-muted-foreground">{{ t("dialog.user.info.avatar_cloning") }}</span>
              <span class="text-muted-foreground">{{
                userDialog.ref.allowAvatarCopying ? t("dialog.user.info.avatar_cloning_allow") : t("dialog.user.info.avatar_cloning_deny")
              }}</span>
            </div>

            <div class="flex justify-between items-center gap-2 text-xs">
              <span class="text-muted-foreground">{{ t("dialog.user.info.id") }}</span>
              <Button
                class="-mr-1.5 h-5 gap-1 px-1.5 text-xs font-normal text-muted-foreground has-[>svg]:px-1.5"
                size="sm"
                variant="ghost"
                @click="copyToClipboard(userDialog.id, t('message.user.id_copied'))"
              >
                <Copy class="size-3" />
                {{ t("dialog.user.info.copy_id") }}
              </Button>
            </div>
          </div>
        </div>

        <div v-if="userDialog.ref.id === currentUser.id && currentUser.homeLocation" class="rounded-xl bg-(--profile-card) p-3">
          <div
            class="text-[10px] font-bold uppercase tracking-wide mb-2 pb-2 border-b border-muted-foreground/20 text-[var(--theme-subtext,inherit)]"
            :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
          >
            {{ t("dialog.user.info.home_location") }}
          </div>
          <div class="flex items-center justify-between gap-2 text-xs cursor-pointer" @click="showWorldDialog(currentUser.homeLocation)">
            <span class="truncate" v-text="userDialog.$homeLocationName"></span>
            <Button
              class="rounded-full size-6 flex-none"
              size="icon-sm"
              variant="ghost"
              :aria-label="t('dialog.user.actions.reset_home')"
              @click.stop="resetHome()"
            >
              <Trash2 class="h-3 w-3 text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <EditNoteAndMemoDialog v-model:visible="isEditNoteAndMemoDialogVisible" />
</template>

<script setup lang="ts">
import Timer from "@/components/Timer.vue";
import { Copy, Info, Languages, Pencil, Trash2, User } from "lucide-vue-next";
import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import IconFrame from "@/components/IconFrame.vue";
import { ref, watch } from "vue";
import Button from "@/components/ui/button/Button.vue";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { storeToRefs } from "pinia";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";
import { logError } from "../../../stores/notification/errors";

import { copyToClipboard, openExternalLink } from "../../../shared/utils/app-actions";
import { formatDateFilter } from "../../../coordinators/date-coordinator";
import UserDialogHistoryRows from "./UserDialogHistoryRows.vue";
import { getFaviconUrl } from "../../../shared/utils/url-utils";
import { isFriendOnline } from "../../../shared/utils/friend";
import { isRealInstance } from "../../../shared/utils/instance";
import { replaceBioSymbols } from "../../../shared/utils/base/string";
import { timeToText, timeAgo } from "../../../shared/utils/base/format";
import { userOnlineForTimestamp } from "../../../shared/utils/user";
import { useUserDisplay } from "../../../composables/use-user-display";
import { refreshInstancePlayerCount } from "../../../coordinators/instance-coordinator";
import { useAdvancedSettingsStore } from "../../../stores/settings/advanced";
import { useAppearanceSettingsStore } from "../../../stores/settings/appearance";
import { useInstanceStore } from "../../../stores/instance";
import { useLocationStore } from "../../../stores/location";
import { useModalStore } from "../../../stores/modal";
import { useUserStore } from "../../../stores/user";
import { useGalleryStore } from "../../../stores/gallery";
import { showWorldDialog } from "../../../coordinators/world-coordinator";
import { queryRequest } from "../../../api/query-request";
import { userRequest } from "../../../api/user";

import InstanceActionBar from "../../InstanceActionBar.vue";
import InstancePeople from "../../InstancePeople.vue";
import { showUserDialog } from "../../../coordinators/user-coordinator";

import EditNoteAndMemoDialog from "./EditNoteAndMemoDialog.vue";

const { t } = useI18n();

const modalStore = useModalStore();
const instanceStore = useInstanceStore();

const { hideUserNotes, hideUserMemos } = storeToRefs(useAppearanceSettingsStore());
const { bioLanguage, translationApi, translationApiType } = storeToRefs(useAdvancedSettingsStore());
const { translateText } = useAdvancedSettingsStore();
const { userDialog, currentUser, currentUserCredits } = storeToRefs(useUserStore());
const { showEditProfileDialog } = useUserStore();
const { fullscreenImageDialog } = storeToRefs(useGalleryStore());

const { lastLocation } = storeToRefs(useLocationStore());
const { userImage, userStatusClass } = useUserDisplay();

const bioCache = ref<{ userId: string | null; translated: string | null }>({
  userId: null,
  translated: null,
});

const isEditNoteAndMemoDialogVisible = ref(false);
const translateLoading = ref(false);

watch(
  () => userDialog.value.loading,
  () => {
    if (userDialog.value.visible) {
      if (userDialog.value.id !== bioCache.value.userId) {
        bioCache.value = {
          userId: null,
          translated: null,
        };
      }
    }
  }
);

function onTabActivated() {
  if (currentUser.value.id === userDialog.value.id && currentUserCredits.value === null) {
    getVRChatCredits();
  }
}

function showEditNoteAndMemoDialog() {
  isEditNoteAndMemoDialogVisible.value = true;
}

async function translateBio() {
  if (translateLoading.value) {
    return;
  }
  const bio = replaceBioSymbols(userDialog.value.publicProfileRef?.bio);
  if (!bio) {
    return;
  }

  const targetLang = bioLanguage.value;

  if (bioCache.value.userId !== userDialog.value.id) {
    bioCache.value.userId = userDialog.value.id;
    bioCache.value.translated = null;
  }

  if (bioCache.value.translated) {
    bioCache.value.translated = null;
    return;
  }

  translateLoading.value = true;
  try {
    const providerLabel = translationApiType.value === "openai" ? "OpenAI" : "Google";
    const translated = await translateText(`${bio}\n\nTranslated by ${providerLabel}`, targetLang);
    if (!translated) {
      throw new Error("No translation returned");
    }

    bioCache.value.translated = translated;
  } catch (err) {
    console.error("Translation failed:", err);
  } finally {
    translateLoading.value = false;
  }
}

function showPreviousInstancesListDialog(userRef: unknown) {
  instanceStore.showPreviousInstancesListDialog("user", userRef).catch(logError);
}

function resetHome() {
  modalStore
    .confirm({
      description: t("confirm.command_question", {
        command: t("dialog.user.actions.reset_home"),
      }),
      title: t("confirm.title"),
    })
    .then(({ ok }) => {
      if (!ok) {
        return;
      }
      return userRequest
        .saveCurrentUser({
          homeLocation: "",
        })
        .then((args) => {
          toast.success(t("message.user.home_reset"));
          return args;
        });
    })
    .catch(logError);
}

function getVRChatCredits() {
  queryRequest
    .fetch("vrchatCredits")
    .then((args) => (currentUserCredits.value = args.json.balance))
    .catch(logError);
}

function showFullscreenImageDialog(imageUrl: string, fileName = "") {
  if (!imageUrl) {
    return;
  }
  const D = fullscreenImageDialog.value;
  D.imageUrl = imageUrl;
  D.fileName = fileName;
  D.visible = true;
}

defineExpose({
  translateBio,
  onTabActivated,
  showEditNoteAndMemoDialog,
  showFullscreenImageDialog,
});
</script>
