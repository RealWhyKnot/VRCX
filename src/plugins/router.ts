import type { App } from "vue";
import { createRouter, createWebHashHistory } from "vue-router";
import type { RouteRecordRaw } from "vue-router";

import { watchState } from "../services/watch-state";

import Login from "./../views/Login/Login.vue";
import MainLayout from "../views/Layout/MainLayout.vue";

const routes: RouteRecordRaw[] = [
  {
    path: "/login",
    name: "login",
    component: Login,
    meta: { public: true },
  },
  {
    path: "/",
    component: MainLayout,
    meta: { requiresAuth: true },
    children: [
      { path: "", redirect: { name: "feed" } },
      { path: "feed", name: "feed", component: () => import("./../views/Feed/Feed.vue") },
      {
        path: "friends-locations",
        name: "friends-locations",
        component: () => import("./../views/FriendsLocations/FriendsLocations.vue"),
      },
      { path: "game-log", name: "game-log", component: () => import("./../views/GameLog/GameLog.vue") },
      { path: "player-list", name: "player-list", component: () => import("./../views/PlayerList/PlayerList.vue") },
      { path: "instance-browser", name: "instance-browser", component: () => import("./../views/Tools/InstanceBrowser.vue") },
      { path: "search", name: "search", component: () => import("./../views/Search/Search.vue") },
      {
        path: "dashboard/:id",
        name: "dashboard",
        component: () => import("./../views/Dashboard/Dashboard.vue"),
        props: true,
        meta: { navKey: "dashboard" },
      },
      {
        path: "favorites/friends",
        name: "favorite-friends",
        component: () => import("./../views/Favorites/FavoritesFriend.vue"),
      },
      {
        path: "favorites/worlds",
        name: "favorite-worlds",
        component: () => import("./../views/Favorites/FavoritesWorld.vue"),
      },
      {
        path: "favorites/avatars",
        name: "favorite-avatars",
        component: () => import("./../views/Favorites/FavoritesAvatar.vue"),
      },
      {
        path: "social/friend-log",
        name: "friend-log",
        component: () => import("./../views/FriendLog/FriendLog.vue"),
      },
      {
        path: "social/moderation",
        name: "moderation",
        component: () => import("./../views/Moderation/Moderation.vue"),
      },
      {
        path: "my-avatars",
        name: "my-avatars",
        component: () => import("./../views/MyAvatars/MyAvatars.vue"),
      },
      {
        path: "notification",
        name: "notification",
        component: () => import("./../views/Notifications/Notification.vue"),
      },
      {
        path: "social/friend-list",
        name: "friend-list",
        component: () => import("./../views/FriendList/FriendList.vue"),
      },
      { path: "social/people-patterns", name: "people-patterns", component: () => import("./../views/Tools/PeoplePatterns.vue") },
      { path: "social/my-groups", name: "my-groups", component: () => import("./../views/Tools/MyGroups.vue") },
      {
        path: "charts",
        name: "charts",
        redirect: { name: "charts-instance" },
      },
      {
        path: "charts/instance",
        name: "charts-instance",
        component: () => import("./../views/Charts/components/InstanceActivity.vue"),
      },
      {
        path: "charts/mutual",
        name: "charts-mutual",
        component: () => import("./../views/Charts/components/MutualFriends.vue"),
      },
      {
        path: "charts/hot-worlds",
        name: "charts-hot-worlds",
        component: () => import("./../views/Charts/components/HotWorlds.vue"),
      },
      { path: "tools", name: "tools", component: () => import("./../views/Tools/Tools.vue") },
      {
        path: "tools/jams",
        name: "jams",
        component: () => import("./../views/Tools/Jams.vue"),
        meta: { navKeys: ["tool-jams", "tools"] },
      },
      {
        path: "tools/gallery",
        name: "gallery",
        component: () => import("./../views/Tools/Gallery.vue"),
        meta: { navKeys: ["tool-gallery", "tools"] },
      },
      {
        path: "tools/screenshot-metadata",
        name: "screenshot-metadata",
        component: () => import("./../views/Tools/ScreenshotMetadata.vue"),
        meta: { navKeys: ["tool-screenshot-metadata", "tools"] },
      },
      {
        path: "tools/vrchat-store",
        name: "vrchat-store",
        component: () => import("./../views/Tools/VRChatStore.vue"),
        meta: { navKeys: ["tool-vrchat-store", "tools"] },
      },
      { path: "tools/instance-browser", redirect: (to) => ({ name: "instance-browser", query: to.query }) },
      { path: "tools/instance-log", redirect: (to) => ({ name: "instance-browser", query: { ...to.query, view: "sightings" } }) },
      { path: "tools/my-groups", redirect: (to) => ({ name: "my-groups", query: to.query }) },
      { path: "tools/people-patterns", redirect: (to) => ({ name: "people-patterns", query: to.query }) },
      {
        path: "settings",
        name: "settings",
        component: () => import("./../views/Settings/Settings.vue"),
        meta: { navKey: "manage", hidesActiveMenuItem: true },
      },
    ],
  },
];

export const router = createRouter({
  history: createWebHashHistory(),

  routes,
});

export function initRouter(app: App): void {
  app.use(router);
}

router.beforeEach((to) => {
  if (to.path === "/social") {
    return false;
  }

  if (to.name === "game-log" && to.query["view"] === "sightings") {
    return { name: "instance-browser", query: to.query };
  }

  if (to.name === "login" && watchState.isLoggedIn) {
    return { name: "feed" };
  }

  const needsAuth = to.matched.some((record) => record.meta["requiresAuth"]);
  if (needsAuth && !watchState.isLoggedIn) {
    const redirect = to.fullPath;
    if (redirect && redirect !== "/feed") {
      return { name: "login", query: { redirect } };
    }
    return { name: "login" };
  }

  return true;
});
