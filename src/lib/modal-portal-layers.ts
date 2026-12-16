const MODAL_PORTAL_ROOT_ID = "vrcx-modal-portal-root";
const APP_PORTAL_ROOT_ID = "x-dialog-portal";

const BASE_Z_INDEX = 10000;
const Z_STEP = 10;

let nextLayerIndex = 0;

function ensureModalPortalRoot(): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }

  let root = document.getElementById(APP_PORTAL_ROOT_ID);
  if (root) {
    root.style.position ||= "relative";
    root.style.isolation ||= "isolate";
    root.style.zIndex ||= String(BASE_Z_INDEX);
    return root;
  }

  root = document.getElementById(MODAL_PORTAL_ROOT_ID);
  if (root) {
    root.style.position ||= "relative";
    root.style.isolation ||= "isolate";
    root.style.zIndex ||= String(BASE_Z_INDEX);
    return root;
  }

  root = document.createElement("div");
  root.id = MODAL_PORTAL_ROOT_ID;
  root.style.position = "relative";
  root.style.isolation = "isolate";
  root.style.zIndex = String(BASE_Z_INDEX);
  document.body.appendChild(root);
  return root;
}

type ModalPortalLayer = {
  element: HTMLDivElement | undefined;
  bringToFront: () => void;
  release: () => void;
};

export function acquireModalPortalLayer(): ModalPortalLayer {
  if (typeof document === "undefined") {
    return {
      element: undefined,
      bringToFront: () => undefined,
      release: () => undefined,
    };
  }

  const element = document.createElement("div");
  let layer: HTMLDivElement | undefined;

  const bringToFront = () => {
    const root = ensureModalPortalRoot();
    if (!root) return;
    const parent = root.closest('[aria-hidden="true"], [inert]') ? document.body : root;
    const next = document.createElement("div");
    next.dataset["vrcxPortalLayer"] = "modal";
    next.style.position = "relative";
    next.style.isolation = "isolate";
    next.style.zIndex = String(BASE_Z_INDEX + ++nextLayerIndex * Z_STEP);
    next.appendChild(element);
    layer?.remove();
    parent.appendChild(next);
    layer = next;
  };

  return { element, bringToFront, release: () => layer?.remove() };
}
