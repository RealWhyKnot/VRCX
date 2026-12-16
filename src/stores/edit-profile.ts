import type { ProfileTheme, PublicProfile } from "vrchat";
import type { Json } from "../types/vrcx";
import { arraysMatch } from "../shared/utils/base/array";
import type { CurrentUserState, EditProfileDialogState } from "./user-state";
import { createEditProfileDialogState } from "./user-state-factories";

function profileValues(user: CurrentUserState, profile: Json<PublicProfile> = {}) {
  const bannerType = profile.bannerType ?? user.bannerType;
  return {
    status: profile.status ?? user.status,
    statusDescription: profile.statusDescription ?? user.statusDescription,
    pronouns: profile.pronouns ?? user.pronouns,
    bio: profile.bio ?? user.bio,
    bioLinks: (profile.bioLinks ?? user.bioLinks).slice(),
    bannerColor: profile.bannerColor ?? user.bannerColor,
    bannerUrl: profile.bannerCustomUrl?.trim() ? profile.bannerCustomUrl : (profile.bannerUrl ?? user.bannerUrl),
    bannerType: bannerType === "customImage" || bannerType === "avatarBanner" ? bannerType : "color",
    iconUrl: profile.iconUrl ?? user.iconUrl,
    userIcon: profile.userIcon ?? user.userIcon,
    themeId: profile.themeId ?? "",
    themeButtonColor: profile.themeButtonColor ?? "",
    themeIconColor: profile.themeIconColor ?? "",
    themeSubtextColor: profile.themeSubtextColor ?? "",
    backgroundType: profile.backgroundType?.trim() ? profile.backgroundType : "default",
    backgroundTextureId: profile.backgroundTextureId ?? "",
    backgroundGradientBottom: profile.backgroundGradientBottom ?? "",
    backgroundGradientTop: profile.backgroundGradientTop ?? "",
    nameplateEffect: profile.nameplateEffect ?? "",
    profileEffect: profile.profileEffect ?? "",
    iconFrame: profile.iconFrame ?? "",
  } satisfies Json<PublicProfile>;
}

export function startProfileEdit(user: CurrentUserState): EditProfileDialogState {
  const initial = profileValues(user);
  return {
    ...createEditProfileDialogState(),
    ...initial,
    selfProfileRef: { ...initial, id: user.id },
    bioLinks: initial.bioLinks.slice(),
    socialStatusHistoryTable: user.statusHistory.map((status, index) => ({ no: index + 1, status })),
    visible: true,
  };
}

export function applyProfileDetails(dialog: EditProfileDialogState, user: CurrentUserState, profile: Json<PublicProfile>) {
  const initial = dialog.selfProfileRef;
  if (initial.id !== user.id || (profile.id && profile.id !== user.id)) {
    dialog.profileStatus = "failed";
    return;
  }
  const next = profileValues(user, profile);
  const fields = ["status", "statusDescription", "pronouns", "bio", "iconUrl", "nameplateEffect", "profileEffect", "iconFrame"] as const;
  for (const field of fields) {
    if (dialog[field] === initial[field]) dialog[field] = next[field];
  }
  if (arraysMatch(dialog.bioLinks, initial.bioLinks)) dialog.bioLinks = next.bioLinks.slice();
  if (dialog.bannerType === initial.bannerType && dialog.bannerUrl === initial.bannerUrl && dialog.bannerColor === initial.bannerColor) {
    dialog.bannerType = next.bannerType;
    dialog.bannerUrl = next.bannerUrl;
    dialog.bannerColor = next.bannerColor;
  }
  const background = ["backgroundType", "backgroundTextureId", "backgroundGradientBottom", "backgroundGradientTop"] as const;
  if (background.every((key) => dialog[key] === initial[key])) {
    for (const key of background) dialog[key] = next[key];
  }
  dialog.userIcon = next.userIcon;
  const themes: (Json<ProfileTheme> | null)[] = Array.isArray(profile.themes) ? profile.themes : [];
  dialog.themes = themes.flatMap((theme) => (theme?.id ? [{ ...theme }] : []));
  dialog.themeId = next.themeId;
  const selected = dialog.themes.find((theme) => theme.id === next.themeId);
  dialog.themeName = selected?.name ?? "";
  dialog.themeButtonColor = next.themeButtonColor || (selected?.buttonColor ?? "");
  dialog.themeIconColor = next.themeIconColor || (selected?.iconColor ?? "");
  dialog.themeSubtextColor = next.themeSubtextColor || (selected?.subtextColor ?? "");
  dialog.selfProfileRef = { ...next, id: user.id };
  dialog.profileStatus = "ready";
}
