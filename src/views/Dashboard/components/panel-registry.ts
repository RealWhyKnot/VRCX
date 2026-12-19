import { defineAsyncComponent } from "vue";

export const panelComponentMap = {
  feed: defineAsyncComponent(() => import("../../Feed/Feed.vue")),
  "friends-locations": defineAsyncComponent(() => import("../../FriendsLocations/FriendsLocations.vue")),
  "game-log": defineAsyncComponent(() => import("../../GameLog/GameLog.vue")),
  "player-list": defineAsyncComponent(() => import("../../PlayerList/PlayerList.vue")),
  search: defineAsyncComponent(() => import("../../Search/Search.vue")),
  "favorite-friends": defineAsyncComponent(() => import("../../Favorites/FavoritesFriend.vue")),
  "favorite-worlds": defineAsyncComponent(() => import("../../Favorites/FavoritesWorld.vue")),
  "favorite-avatars": defineAsyncComponent(() => import("../../Favorites/FavoritesAvatar.vue")),
  "friend-log": defineAsyncComponent(() => import("../../FriendLog/FriendLog.vue")),
  "friend-list": defineAsyncComponent(() => import("../../FriendList/FriendList.vue")),
  moderation: defineAsyncComponent(() => import("../../Moderation/Moderation.vue")),
  notification: defineAsyncComponent(() => import("../../Notifications/Notification.vue")),
  "my-avatars": defineAsyncComponent(() => import("../../MyAvatars/MyAvatars.vue")),
  "charts-instance": defineAsyncComponent(() => import("../../Charts/components/InstanceActivity.vue")),
  "charts-mutual": defineAsyncComponent(() => import("../../Charts/components/MutualFriends.vue")),
  "charts-hot-worlds": defineAsyncComponent(() => import("../../Charts/components/HotWorlds.vue")),
  tools: defineAsyncComponent(() => import("../../Tools/Tools.vue")),
  "widget:feed": defineAsyncComponent(() => import("../widgets/FeedWidget.vue")),
  "widget:game-log": defineAsyncComponent(() => import("../widgets/GameLogWidget.vue")),
  "widget:instance": defineAsyncComponent(() => import("../widgets/InstanceWidget.vue")),
};
