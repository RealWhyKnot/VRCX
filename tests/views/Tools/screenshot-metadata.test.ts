import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";

const mocks = vi.hoisted(() => ({
  getLastScreenshot: vi.fn<() => Promise<string>>(),
  getScreenshotMetadata: vi.fn<(path: string) => Promise<string>>(),
  getExtraScreenshotData: vi.fn<(path: string, needsCarousel: boolean) => Promise<string>>(),
  getScreenshotBase64: vi.fn<(path: string) => Promise<string | null>>(),
  uploadGalleryImage: vi.fn<(base64Body: string) => Promise<unknown>>(),
  handleGalleryImageAdd: vi.fn<(args: unknown) => void>(),
  toastError: vi.fn<(msg: string) => void>(),
  toastSuccess: vi.fn<(msg: string) => void>(),
}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn(() => Promise.resolve()) }) }));
vi.mock("vue-sonner", () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));
vi.mock("pinia", async (i) => ({ ...(await i<Record<string, unknown>>()), storeToRefs: (s: unknown) => s }));

vi.mock("@/stores/gallery", () => ({
  useGalleryStore: () => ({
    showFullscreenImageDialog: vi.fn(),
    handleGalleryImageAdd: mocks.handleGalleryImageAdd,
    fullscreenImageDialog: ref({ visible: false }),
  }),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ isLocalUserVrcPlusSupporter: ref(true) }),
}));
vi.mock("@/stores/vrcx", () => ({
  useVrcxStore: () => ({ currentlyDroppingFile: ref(null) }),
}));
vi.mock("@/api/vrc-plus-image", () => ({
  vrcPlusImageRequest: { uploadGalleryImage: mocks.uploadGalleryImage },
}));
vi.mock("@/coordinators/date-coordinator", () => ({ formatDateFilter: (v: string) => v }));
vi.mock("@/coordinators/user-coordinator", () => ({ lookupUser: vi.fn() }));
vi.mock("@/components/Location.vue", () => ({ default: { template: "<div />" } }));
vi.mock("@/components/ui/button/Button.vue", () => ({
  default: { emits: ["click"], template: "<button @click=\"$emit('click')\"><slot /></button>" },
}));
vi.mock("@/components/ui/button-group/ButtonGroup.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/badge/Badge.vue", () => ({ default: { template: "<span><slot /></span>" } }));
vi.mock("@/components/ui/kbd/Kbd.vue", () => ({ default: { template: "<kbd><slot /></kbd>" } }));
vi.mock("@/components/ui/input-group/InputGroupSearch.vue", () => ({ default: { template: "<input />" } }));
vi.mock("@/components/ui/select/Select.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/select/SelectContent.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/select/SelectGroup.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/select/SelectItem.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/select/SelectTrigger.vue", () => ({ default: { template: "<div><slot /></div>" } }));
vi.mock("@/components/ui/select/SelectValue.vue", () => ({ default: { template: "<span />" } }));

import ScreenshotMetadata from "../../../src/views/Tools/ScreenshotMetadata.vue";

describe("ScreenshotMetadata.vue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLastScreenshot.mockResolvedValue("C:\\shots\\shot.png");
    mocks.getScreenshotMetadata.mockResolvedValue(
      JSON.stringify({
        sourceFile: "C:\\shots\\shot.png",
        fileName: "shot.png",
        filePath: "C:\\shots\\shot.png",
        fileSizeBytes: 1024,
      })
    );
    mocks.getExtraScreenshotData.mockResolvedValue(JSON.stringify({ filePath: "C:\\shots\\shot.png", fileSizeBytes: 1024 }));
    vi.stubGlobal("AppApi", {
      GetLastScreenshot: mocks.getLastScreenshot,
      GetScreenshotMetadata: mocks.getScreenshotMetadata,
      GetExtraScreenshotData: mocks.getExtraScreenshotData,
      GetScreenshotBase64: mocks.getScreenshotBase64,
    });
  });

  test("stops upload and shows error toast when GetScreenshotBase64 returns null", async () => {
    mocks.getScreenshotBase64.mockResolvedValue(null);
    const wrapper = mount(ScreenshotMetadata);
    await flushPromises();

    const uploadButton = wrapper.findAll("button").find((btn) => btn.text().includes("dialog.screenshot_metadata.upload"));
    expect(uploadButton).toBeDefined();
    await uploadButton?.trigger("click");
    await flushPromises();

    expect(mocks.uploadGalleryImage).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith("message.gallery.failed");
  });

  test("uploads screenshot when GetScreenshotBase64 returns base64 data", async () => {
    mocks.getScreenshotBase64.mockResolvedValue("iVBORw0KGgo=");
    mocks.uploadGalleryImage.mockResolvedValue({ id: "file_1" });
    const wrapper = mount(ScreenshotMetadata);
    await flushPromises();

    const uploadButton = wrapper.findAll("button").find((btn) => btn.text().includes("dialog.screenshot_metadata.upload"));
    await uploadButton?.trigger("click");
    await flushPromises();

    expect(mocks.uploadGalleryImage).toHaveBeenCalledWith("iVBORw0KGgo=");
    expect(mocks.handleGalleryImageAdd).toHaveBeenCalledWith({ id: "file_1" });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("message.gallery.uploaded");
  });
});
