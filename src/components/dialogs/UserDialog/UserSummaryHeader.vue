<template>
  <div class="rounded-b-lg rounded-t-[15px] bg-(--profile-card) overflow-hidden flex flex-col relative">
    <ProfileEffect :profile-effect="userDialog.ref.profileEffect ?? ''" class="z-1" />
    <div class="relative h-12 sm:h-auto sm:aspect-17/6">
      <div
        v-if="userDialog.loading || profileImageError || userDialog.ref.bannerType === 'color' || !userDialog.ref.bannerUrl"
        class="absolute inset-0 bg-[var(--banner-colour)]"
        :style="{
          '--banner-colour': userDialog.ref.bannerColor ? `#${userDialog.ref.bannerColor}` : 'hsl(var(--muted))',
        }"
      ></div>
      <button
        v-else
        type="button"
        class="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        @click="showFullscreenImageDialog(userDialog.ref.bannerUrl)"
      >
        <img
          class="block size-full object-cover"
          :src="userDialog.ref.bannerUrl"
          :alt="t('dialog.edit_profile.banner')"
          loading="lazy"
          @error="profileImageError = true"
        />
      </button>
      <div class="absolute bottom-0 pt-7 sm:pt-10 right-2.5 z-30 translate-y-1/2 flex gap-1 sm:gap-1.5">
        <TooltipWrapper v-if="userDialog.isBlock" :content="t('dialog.user.actions.moderation_block')" side="top">
          <XCircle class="h-6 w-6 text-red-400" />
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.isMute" :content="t('dialog.user.actions.moderation_mute')" side="top">
          <VolumeX class="h-6 w-6 text-red-400" />
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.isMuteChat" :content="t('dialog.user.actions.moderation_disable_chatbox')" side="top">
          <MessageCircle class="h-6 w-6 text-red-400" />
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.isHideAvatar" :content="t('dialog.user.actions.moderation_hide_avatar')" side="top">
          <User class="h-6 w-6 text-red-400" />
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.isInteractOff" :content="t('dialog.user.actions.moderation_disable_avatar_interaction')" side="top">
          <Hand class="h-6 w-6 text-red-400" />
        </TooltipWrapper>
      </div>
      <div class="absolute bottom-0 left-3 z-20 size-14 sm:size-24 translate-y-1/2">
        <div class="w-full h-full overflow-hidden rounded-full avatar-shadow">
          <Image
            v-if="userDialog.loading || userIconError || !userDialog.publicProfileRef?.iconUrl"
            class="w-full! h-full! object-cover text-muted-foreground bg-accent"
          />
          <button
            v-else
            type="button"
            class="block size-full rounded-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            @click.stop="showFullscreenImageDialog(userDialog.publicProfileRef?.iconUrl ?? '')"
          >
            <img
              class="size-full object-cover"
              :src="userDialog.publicProfileRef.iconUrl"
              :alt="t('dialog.edit_profile.icon')"
              loading="lazy"
              @error="userIconError = true"
            />
          </button>
        </div>
        <IconFrame :icon-frame="userDialog.ref.iconFrame ?? ''" class="z-2" />
      </div>
    </div>

    <NameplateEffect :nameplate-effect="userDialog.ref.nameplateEffect ?? ''" class="max-sm:top-12! max-sm:h-7!" />

    <div class="relative isolate flex flex-col gap-2 px-3 pb-3 pt-9 sm:pt-15 z-40 pointer-events-none *:pointer-events-auto">
      <div class="flex gap-1.5 items-center">
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-x-1 leading-snug">
            <template v-if="userDialog.previousDisplayNames.length > 0">
              <TooltipWrapper side="bottom">
                <template #content>
                  <span>{{ t("dialog.user.previous_display_names") }}</span>
                  <div v-for="data in userDialog.previousDisplayNames" :key="data.displayName ?? undefined" placement="top">
                    <span>{{ data.displayName }}</span>
                    <span v-if="data.updated_at"> &horbar; {{ formatDateFilter(data.updated_at, "long") }}</span>
                  </div>
                </template>
                <ChevronDown class="inline-block" />
              </TooltipWrapper>
            </template>
            <button
              type="button"
              class="max-w-full min-h-6 text-left font-bold cursor-pointer wrap-anywhere rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
              :title="userDialog.ref.displayName || userDialog.id"
              @click="copyUserDisplayName(userDialog.ref.displayName || userDialog.id)"
              v-text="userDialog.ref.displayName || userDialog.id"
            ></button>
            <TooltipWrapper v-if="userDialog.publicProfileRef?.isEconomyCreator" side="top" :content="t('dialog.user.info.economy_creator')">
              <BadgeCheck class="h-3.5 w-3.5 text-(--brand-blue)" />
            </TooltipWrapper>
            <span v-if="userDialog.ref.pronouns" class="basis-full h-0"></span>
            <TooltipWrapper v-if="userDialog.ref.pronouns" side="top" :content="t('dialog.user.pronouns')">
              <span class="x-grey font-mono text-xs wrap-anywhere" v-text="replaceBioSymbols(userDialog.ref.pronouns)"></span>
            </TooltipWrapper>
          </div>
          <button
            v-if="isOwnProfile && currentUser.username"
            type="button"
            class="x-grey min-h-6 max-w-full font-mono text-xs text-left wrap-anywhere cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            @click="copyToClipboard(currentUser.username)"
            v-text="currentUser.username"
          ></button>
        </div>
        <UserActionDropdown class="flex-none mt-0.5" :user-dialog-command="userDialogCommand" />
      </div>

      <component
        :is="isOwnProfile ? 'button' : 'div'"
        v-if="userDialog.ref.status || userDialog.ref.statusDescription"
        :type="isOwnProfile ? 'button' : undefined"
        class="flex items-center gap-1.5 text-left text-xs text-muted-foreground"
        :class="{ 'min-h-6 cursor-pointer rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring': isOwnProfile }"
        @click="isOwnProfile && showEditProfileDialog()"
      >
        <span v-if="isOwnProfile" class="sr-only">{{ t("dialog.user.actions.edit_status") }}</span>
        <TooltipWrapper v-if="userDialog.ref.status" side="top">
          <template #content>
            <span>{{ getUserStateText(userDialog.ref) }}</span>
          </template>
          <i class="x-user-status mt-0.5 flex-none" :class="userStatusClass(userDialog.ref)"></i>
        </TooltipWrapper>
        <span class="min-w-0 wrap-anywhere">{{ userDialog.ref.statusDescription || getUserStateText(userDialog.ref) }}</span>
      </component>

      <div v-show="!userDialog.loading" class="flex flex-wrap gap-1 text-xs">
        <TooltipWrapper side="top" :content="t('dialog.user.tags.trust_level')">
          <Badge variant="outline" class="name h-5 px-1.5 text-xs leading-none" :class="userDialog.ref.$trustClass">
            <Shield class="h-2.5 w-2.5" />
            <span class="text-[color:color-mix(in_oklab,currentColor_80%,var(--foreground))]">{{ userDialog.ref.$trustLevel }}</span>
          </Badge>
        </TooltipWrapper>
        <AccountStandingPopover
          v-if="userDialog.id === currentUser.id"
          :active="userDialog.visible && userDialog.id === currentUser.id"
          :fallback-standing="currentUser.accountStanding"
        />
        <TooltipWrapper v-if="userDialog.ref.ageVerified && userDialog.ref.ageVerificationStatus" side="top" :content="t('dialog.user.tags.age_verified')">
          <Badge variant="outline" class="h-5 px-1.5 text-xs leading-none text-(--brand-blue) border-(--brand-blue)!">
            <template v-if="userDialog.ref.ageVerificationStatus === '18+'"> <IdCard class="h-2.5 w-2.5" /> 18+ </template>
            <template v-else>
              <IdCard class="h-2.5 w-2.5" />
            </template>
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.isFriend && userDialog.friend" side="top" :content="t('dialog.user.tags.friend_number')">
          <Badge variant="outline" class="h-5 px-1.5 text-xs leading-none text-amber-400 border-amber-400!">
            <UserPlus class="h-2.5 w-2.5" />
            {{ userDialog.ref.$friendNumber ? userDialog.ref.$friendNumber : "" }}
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.mutualFriendCount" side="top" :content="t('dialog.user.tags.mutual_friends')">
          <Badge variant="outline" class="h-5 px-1.5 text-xs leading-none border-zinc-500/50! dark:border-zinc-400!">
            <Users class="h-2.5 w-2.5" />
            {{ userDialog.mutualFriendCount }}
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.mutualGroupCount" side="top" :content="t('dialog.user.tags.mutual_groups')">
          <Badge variant="outline" class="h-5 px-1.5 text-xs leading-none border-zinc-500/50! dark:border-zinc-400!">
            <Network class="h-2.5 w-2.5" />
            {{ userDialog.mutualGroupCount }}
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-if="userDialog.ref.discordId" side="top" :content="t('dialog.user.tags.open_in_discord')">
          <Badge
            variant="outline"
            class="h-5 px-1.5 text-xs leading-none text-(--brand-discord) border-(--brand-discord)! cursor-pointer"
            @click="openDiscordProfile(userDialog.ref.discordId)"
          >
            <i class="ri-discord-line inline-flex mt-0.5 h-3 w-3 items-center justify-center text-xs leading-none before:block before:leading-none"></i>
            {{ t("dialog.user.tags.discord") }}
          </Badge>
        </TooltipWrapper>
        <Badge v-if="userDialog.ref.$isTroll" variant="outline" class="x-tag-troll h-5 px-1.5 text-xs leading-none">
          {{ t("view.settings.appearance.user_colors.trust_levels.nuisance") }}
        </Badge>
        <Badge v-if="userDialog.ref.$isProbableTroll" variant="outline" class="x-tag-troll h-5 px-1.5 text-xs leading-none">
          {{ t("view.favorite.avatars.almost_nuisance") }}
        </Badge>
        <Badge v-if="userDialog.ref.$isModerator" variant="outline" class="x-tag-vip h-5 px-1.5 text-xs leading-none">
          {{ t("dialog.user.tags.vrchat_team") }}
        </Badge>
        <TooltipWrapper v-if="userDialog.ref.$platform === 'standalonewindows'" side="top" content="PC">
          <Badge variant="outline" class="h-5 px-1.5 text-xs text-platform-pc border-platform-pc!">
            <Monitor class="h-3 w-3 text-platform-pc" />
            <span class="text-[color:color-mix(in_oklab,currentColor_80%,var(--foreground))]">PC</span>
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-else-if="userDialog.ref.$platform === 'android'" side="top" content="Android">
          <Badge variant="outline" class="h-5 px-1.5 text-xs text-platform-quest border-platform-quest!">
            <Smartphone class="h-3 w-3 text-platform-quest" />
            Android
          </Badge>
        </TooltipWrapper>
        <TooltipWrapper v-else-if="userDialog.ref.$platform === 'ios'" side="top" content="iOS">
          <Badge variant="outline" class="h-5 px-1.5 text-xs text-platform-ios border-platform-ios">
            <Apple class="h-3 w-3 text-platform-ios" />
            iOS
          </Badge>
        </TooltipWrapper>
        <Badge v-else-if="userDialog.ref.$platform" variant="outline" class="h-5 px-1.5 text-xs leading-none text-muted-foreground">
          {{ userDialog.ref.$platform }}
        </Badge>
        <Badge
          v-if="userDialog.ref.$customTag"
          variant="outline"
          class="name h-5 px-1.5 text-xs leading-none text-[var(--custom-tag-colour,var(--foreground))] [border-color:var(--custom-tag-colour,var(--border))]"
          :style="{
            '--custom-tag-colour': userDialog.ref.$customTagColour,
          }"
          >{{ userDialog.ref.$customTag }}</Badge
        >
      </div>

      <div v-if="userDialog.ref.$languages && userDialog.ref.$languages.length" class="flex flex-wrap gap-1">
        <Badge
          v-for="item in userDialog.ref.$languages"
          :key="item.key"
          variant="outline"
          class="h-5 px-1.5 inline-flex items-center gap-1 text-xs leading-none border-muted-foreground/30"
        >
          <span class="flags inline-block shrink-0 self-center" :class="languageClass(item.key)"></span>
          <span class="inline-flex items-center leading-none">{{ item.value }} ({{ item.key }})</span>
        </Badge>
      </div>

      <div v-if="userDialog.publicProfileRef?.badges && userDialog.publicProfileRef?.badges.length" class="flex flex-wrap gap-1.5">
        <TooltipWrapper v-for="badge in userDialog.publicProfileRef?.badges" :key="badge.badgeId" side="top">
          <template #content>
            <span>{{ badge.badgeName }}</span>
            <span v-if="badge.hidden">&nbsp;(Hidden)</span>
          </template>
          <div class="inline-block">
            <Popover>
              <PopoverTrigger as-child>
                <img
                  class="cursor-pointer hover:grayscale-0 h-[30px] w-[30px] rounded-[var(--radius-sm)] object-cover"
                  :src="badge.badgeImageUrl"
                  :class="{ grayscale: badge.hidden }"
                  loading="lazy"
                />
              </PopoverTrigger>
              <PopoverContent side="right" class="w-75">
                <img
                  :src="badge.badgeImageUrl"
                  :class="['cursor-pointer', 'max-w-full', 'max-h-full']"
                  loading="lazy"
                  @click="showFullscreenImageDialog(badge.badgeImageUrl)"
                />
                <br />
                <div class="block w-[275px] [word-break:normal]">
                  <span>{{ badge.badgeName }}</span>
                  <br />
                  <span class="x-grey text-xs">{{ badge.badgeDescription }}</span>
                  <br />
                  <span v-if="badge.assignedAt" class="x-grey font-mono text-xs">
                    {{ t("dialog.user.badges.assigned") }}:
                    {{ formatDateFilter(badge.assignedAt, "long") }}
                  </span>
                  <template v-if="userDialog.id === currentUser.id">
                    <br />
                    <label class="inline-flex items-center gap-2 mt-1.5">
                      <Checkbox :model-value="badge.hidden === true" @update:model-value="setBadgeHidden(badge, $event)" />
                      <span>{{ t("dialog.user.badges.hidden") }}</span>
                    </label>
                    <br />
                    <label class="inline-flex items-center gap-2">
                      <Checkbox :model-value="badge.showcased === true" @update:model-value="setBadgeShowcased(badge, $event)" />
                      <span>{{ t("dialog.user.badges.showcased") }}</span>
                    </label>
                  </template>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </TooltipWrapper>
      </div>

      <div
        v-if="currentUser.id === userDialog.id && userDialog.visible && currentUser.id"
        class="border-t border-muted-foreground/20 flex flex-col gap-1.5 pt-1.5"
        data-testid="user-subscription-section"
      >
        <UserSubscriptionStatus :user-id="currentUser.id" :is-supporter="currentUser.$isVRCPlus" />
      </div>

      <div v-if="currentUser.id === userDialog.id" class="border-t border-muted-foreground/20 flex flex-col pt-1.5">
        <button
          v-for="option in profilePreferences"
          :key="option.label"
          type="button"
          class="flex min-h-6 justify-between items-center gap-2 rounded-sm text-left text-xs text-muted-foreground cursor-pointer transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          :aria-pressed="option.enabled ?? false"
          @click="option.toggle()"
        >
          <span class="wrap-anywhere">{{ option.label }}</span>
          <span aria-hidden="true">{{ option.enabled ? t("dialog.user.info.avatar_cloning_allow") : t("dialog.user.info.avatar_cloning_deny") }}</span>
        </button>
      </div>
    </div>
  </div>

  <div class="rounded-xl bg-(--profile-card) p-3 flex flex-col mt-2">
    <div
      class="text-[10px] font-bold uppercase tracking-wide mb-2 pb-2 border-b border-muted-foreground/20 text-[var(--theme-subtext,inherit)]"
      :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
    >
      {{ t("dialog.user.info.avatar_info") }}
      <span class="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        <TooltipWrapper v-if="!hasAvatarSet" side="right" :content="t('dialog.user.info.icon_hides_avatar')">
          <Info class="inline-block h-3 w-3 align-middle text-[var(--theme-icon,inherit)]" :style="{ '--theme-icon': userDialog.theme.iconColor }" />
        </TooltipWrapper>
      </span>
    </div>
    <div class="text-xs flex justify-between gap-2">
      <template v-if="avatarImageUrl">
        <AvatarInfo
          :key="avatarImageUrl"
          :imageurl="avatarImageUrl"
          :userid="userDialog.id"
          :avatartags="userDialog.ref.currentAvatarTags"
          class="inline-block"
        />
        <button
          type="button"
          class="h-12 w-16 flex-none rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
          @click="showFullscreenImageDialog(avatarImageUrl)"
        >
          <img class="size-full rounded-lg object-cover" :src="avatarImageUrl" :alt="t('dialog.user.info.avatar_info')" loading="lazy" />
        </button>
      </template>
      <template v-else>
        <div class="text-xs text-muted-foreground">&mdash;</div>
      </template>
    </div>
  </div>

  <div class="rounded-xl bg-(--profile-card) p-3 flex flex-col mt-2">
    <div
      class="text-[10px] font-bold uppercase tracking-wide mb-2 pb-2 border-b border-muted-foreground/20 text-[var(--theme-subtext,inherit)]"
      :style="{ '--theme-subtext': userDialog.theme.subtextColor }"
    >
      {{ t("dialog.user.info.represented_group") }}
    </div>
    <div
      v-if="userDialog.isRepresentedGroupLoading || (userDialog.representedGroup && userDialog.representedGroup.isRepresenting)"
      class="flex items-center gap-2.5 cursor-pointer"
      @click="showGroupDialog(userDialog.representedGroup.groupId)"
    >
      <div class="flex-1 min-w-0">
        <div class="text-xs font-medium truncate">
          <span v-if="userDialog.representedGroup.ownerId === userDialog.id" class="mr-1">👑</span>
          <span v-text="userDialog.representedGroup.name"></span>
        </div>
        <div class="text-xs text-muted-foreground">({{ userDialog.representedGroup.memberCount }})</div>
      </div>
      <div class="inline-block flex-none mr-0">
        <Avatar
          class="cursor-pointer size-10! rounded-lg! [background:var(--group-icon-background)]"
          :style="{ '--group-icon-background': userDialog.isRepresentedGroupLoading ? 'var(--muted)' : '' }"
          @click.stop="showFullscreenImageDialog(userDialog.representedGroup.iconUrl)"
        >
          <AvatarImage
            :src="userDialog.representedGroup.$thumbnailUrl"
            @load="userDialog.isRepresentedGroupLoading = false"
            @error="userDialog.isRepresentedGroupLoading = false"
          />
          <AvatarFallback class="rounded-lg!">
            <Image class="size-4 text-muted-foreground" />
          </AvatarFallback>
        </Avatar>
      </div>
    </div>
    <div v-else class="text-xs text-muted-foreground">&mdash;</div>

    <div class="mt-2">
      <img
        v-if="userDialog.representedGroup.bannerUrl"
        class="w-full rounded-lg object-cover cursor-pointer h-[80px] aspect-6/1"
        :src="userDialog.representedGroup.bannerUrl"
        loading="lazy"
        @click="showFullscreenImageDialog(userDialog.representedGroup.bannerUrl)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  Apple,
  BadgeCheck,
  ChevronDown,
  IdCard,
  Image,
  Info,
  Monitor,
  Network,
  Shield,
  Smartphone,
  Hand,
  UserPlus,
  Users,
  XCircle,
  VolumeX,
  MessageCircle,
  User,
} from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import Avatar from "@/components/ui/avatar/Avatar.vue";
import AvatarFallback from "@/components/ui/avatar/AvatarFallback.vue";
import AvatarImage from "@/components/ui/avatar/AvatarImage.vue";
import { copyToClipboard, openDiscordProfile } from "../../../shared/utils/app-actions";
import { formatDateFilter } from "../../../coordinators/date-coordinator";
import { languageClass } from "../../../shared/utils/user";
import { replaceBioSymbols } from "../../../shared/utils/base/string";
import { useUserDisplay } from "../../../composables/use-user-display";
import Popover from "../../ui/popover/Popover.vue";
import PopoverContent from "../../ui/popover/PopoverContent.vue";
import PopoverTrigger from "../../ui/popover/PopoverTrigger.vue";
import { useGalleryStore } from "../../../stores/gallery";
import UserSubscriptionStatus from "./UserSubscriptionStatus.vue";
import { useUserStore } from "../../../stores/user";
import Badge from "../../ui/badge/Badge.vue";
import Checkbox from "../../ui/checkbox/Checkbox.vue";
import IconFrame from "../../IconFrame.vue";
import NameplateEffect from "../../NameplateEffect.vue";
import ProfileEffect from "../../ProfileEffect.vue";

import AccountStandingPopover from "./AccountStandingPopover.vue";
import UserActionDropdown from "./UserActionDropdown.vue";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";
import { getAvatarName } from "@/coordinators/avatar-coordinator";

type UserDialogBadge = {
  badgeId: string;
  hidden?: boolean | null | undefined;
  showcased: boolean;
};

const props = defineProps<{
  getUserStateText: (user: { state?: string; status?: string }) => string;
  copyUserDisplayName: (displayName: string) => void;
  toggleBadgeVisibility: (badge: UserDialogBadge) => Promise<void>;
  toggleBadgeShowcased: (badge: UserDialogBadge) => Promise<void>;
  userDialogCommand: (command: string) => void;
}>();

const { t } = useI18n();

const { userDialog, currentUser, currentUserClientConfig } = storeToRefs(useUserStore());
const {
  toggleSharedConnectionsOptOut,
  toggleDiscordFriendsOptOut,
  toggleAgeVerificationVisibility,
  toggleAvatarCopying,
  toggleAllowBooping,
  toggleReducedProfileAnimations,
} = useUserStore();

const { showFullscreenImageDialog } = useGalleryStore();
const { userStatusClass } = useUserDisplay();
const { showEditProfileDialog } = useUserStore();

const isOwnProfile = computed(() => userDialog.value.ref.id === currentUser.value.id);
const profilePreferences = computed(() => [
  { label: t("dialog.user.info.avatar_cloning"), enabled: currentUser.value.allowAvatarCopying, toggle: toggleAvatarCopying },
  { label: t("dialog.user.info.booping"), enabled: currentUser.value.isBoopingEnabled, toggle: toggleAllowBooping },
  { label: t("dialog.user.info.show_mutual_friends"), enabled: !currentUser.value.hasSharedConnectionsOptOut, toggle: toggleSharedConnectionsOptOut },
  { label: t("dialog.user.info.show_discord_connections"), enabled: !currentUser.value.hasDiscordFriendsOptOut, toggle: toggleDiscordFriendsOptOut },
  ...(currentUser.value.ageVerified
    ? [
        {
          label: t("dialog.user.info.display_age_verification"),
          enabled: currentUser.value.ageVerificationStatus !== "hidden",
          toggle: toggleAgeVerificationVisibility,
        },
      ]
    : []),
  {
    label: t("dialog.user.info.reduced_profile_animations"),
    enabled: currentUserClientConfig.value.accessReduceDecorAnim,
    toggle: toggleReducedProfileAnimations,
  },
]);

const profileImageError = ref(false);
const userIconError = ref(false);
const hasAvatarSet = ref(false);
const avatarImageUrl = computed(() => {
  if (userDialog.value.id === currentUser.value.id) {
    return currentUser.value.currentAvatarImageUrl;
  }

  return hasAvatarSet.value ? userDialog.value.publicProfileRef?.iconUrl : "";
});

watch(
  () => userDialog.value.publicProfileRef?.iconUrl,
  async (iconUrl) => {
    userIconError.value = false;
    hasAvatarSet.value = false;

    const avatarInfo = await getAvatarName(iconUrl ?? "");
    if (iconUrl === userDialog.value.publicProfileRef?.iconUrl) {
      hasAvatarSet.value = Boolean(avatarInfo.ownerId);
    }
  },
  { immediate: true }
);

watch(
  () => userDialog.value.id,
  () => {
    profileImageError.value = false;
    userIconError.value = false;
  }
);

const getUserStateText = props.getUserStateText;
const copyUserDisplayName = props.copyUserDisplayName;
const toggleBadgeVisibility = props.toggleBadgeVisibility;
const toggleBadgeShowcased = props.toggleBadgeShowcased;
const userDialogCommand = props.userDialogCommand;

function setBadgeHidden(badge: UserDialogBadge, value: unknown) {
  badge.hidden = value === true;
  toggleBadgeVisibility(badge).catch((err: unknown) => {
    console.error(err);
  });
}

function setBadgeShowcased(badge: UserDialogBadge, value: unknown) {
  badge.showcased = value === true;
  toggleBadgeShowcased(badge).catch((err: unknown) => {
    console.error(err);
  });
}
</script>

<style scoped>
.avatar-shadow {
  filter: drop-shadow(0 0 1px var(--color-shadow-strong)) drop-shadow(0 0 4px var(--color-shadow-medium)) drop-shadow(0 2px 8px var(--color-shadow-soft));
}
</style>
