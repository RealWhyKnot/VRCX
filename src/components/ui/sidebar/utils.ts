import { createContext } from "reka-ui";
import type { ComputedRef, Ref } from "vue";

export type SidebarContext = {
  state: ComputedRef<"expanded" | "collapsed">;
  open: Ref<boolean | undefined>;
  setOpen: (isOpen: boolean) => void;
  isMobile: Ref<boolean>;
  openMobile: Ref<boolean>;
  setOpenMobile: (isOpen: boolean) => void;
  toggleSidebar: () => void;
};

export const SIDEBAR_COOKIE_NAME = "sidebar_state";
export const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
export const SIDEBAR_WIDTH = "16rem";
export const SIDEBAR_MOBILE_QUERY = "(max-width: 768px)";
export const SIDEBAR_WIDTH_MOBILE = "18rem";
export const SIDEBAR_WIDTH_ICON = "3rem";
export const SIDEBAR_KEYBOARD_SHORTCUT = "b";

export const [useSidebar, provideSidebarContext] = createContext<SidebarContext>("Sidebar");
