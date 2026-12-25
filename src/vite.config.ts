import { resolve } from "node:path";

import fs from "node:fs";

import { defineConfig, loadEnv } from "vite";
import type { Plugin } from "vite";
import { browserslistToTargets } from "lightningcss";

import browserslist from "browserslist";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";

import { languageCodes } from "./localization/locales";

const notoSuffixLanguages = new Map([
  ["jp", "ja"],
  ["sc", "zh-CN"],
  ["tc", "zh-TW"],
  ["kr", "ko"],
]);

function remixiconWoff2Only(): Plugin {
  return {
    name: "remixicon-woff2-only",
    generateBundle(_, bundle) {
      for (const key of Object.keys(bundle)) {
        if (/remixicon\.(eot|ttf|svg|woff)$/.test(key)) {
          Reflect.deleteProperty(bundle, key);
        }
      }
    },
  };
}

function getAssetLanguage(assetId: string | undefined): string | null {
  if (!assetId) return null;

  if (assetId.endsWith(".json")) {
    const language = assetId.split(".json")[0];

    if (language !== undefined && languageCodes.includes(language)) return language;
  }

  const suffix = assetId.split("noto-sans-")[1]?.split("-")[0];
  const language = suffix === undefined ? undefined : notoSuffixLanguages.get(suffix);

  return language ?? null;
}

function getManualChunk(moduleId: string): string | undefined {
  const basename = moduleId.split("/").pop();
  const language = getAssetLanguage(basename);
  if (!language) return;

  return `i18n/${language}`;
}

const defaultAssetName = "[name][extname]";

function isFont(name: string): boolean {
  return /\.(woff2?|ttf|otf|eot)$/.test(name);
}

function getAssetFilename({ name }: { name?: string }): string {
  const language = getAssetLanguage(name);
  if (!name || !language) return `assets/${defaultAssetName}`;

  if (isFont(name)) return "assets/fonts/[name][extname]";
  return "assets/i18n/[name][extname]";
}

export default defineConfig(({ mode }) => {
  const { SENTRY_AUTH_TOKEN: sentryAuthToken } = loadEnv(mode, process.cwd(), "");

  const shouldBuildAndUploadSourceMaps = !!sentryAuthToken;

  const version = fs.readFileSync(new URL("../Version", import.meta.url), "utf-8").trim();

  const isNightly = mode === "development" || version.split("-").at(-1)?.length === 7;

  return {
    base: "",
    plugins: [
      remixiconWoff2Only(),
      vue(),
      vueJsx({
        tsTransform: "built-in",
      }),
      tailwindcss(),
      shouldBuildAndUploadSourceMaps &&
        import("@sentry/vite-plugin").then(({ sentryVitePlugin }) =>
          sentryVitePlugin({
            authToken: sentryAuthToken,
            project: "vrcx-web",
            release: {
              name: version,
            },
            sourcemaps: {
              assets: "./build/html/**",
              delete: true,
              ignore: [],
            },
          })
        ),
    ],
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "."),
      },
    },
    css: {
      transformer: "lightningcss",
      lightningcss: {
        drafts: {
          customMedia: true,
        },
        errorRecovery: true,
        targets: browserslistToTargets(browserslist("Chrome 145")),
      },
    },
    optimizeDeps: {
      include: ["vue", "vue/jsx-runtime", "reka-ui", "pinia", "vue-i18n", "tailwindcss", "lucide-vue-next", "@vueuse/core", "vue-sonner", "dayjs"],
    },
    define: {
      VERSION: JSON.stringify(version),
      isBuildNightly: JSON.stringify(isNightly),
    },
    server: {
      port: 9000,
      strictPort: true,
    },
    build: {
      target: "chrome145",
      outDir: "../build/html",
      license: true,
      emptyOutDir: true,
      copyPublicDir: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 5000,
      sourcemap: shouldBuildAndUploadSourceMaps ? "hidden" : false,
      assetsInlineLimit(filePath: string, content: Uint8Array) {
        if (isFont(filePath)) return false;
        if (filePath.endsWith(".json")) return false;
        return content.length <= 40960;
      },
      rolldownOptions: {
        preserveEntrySignatures: false,
        input: {
          index: resolve(import.meta.dirname, "./index.html"),
          vr: resolve(import.meta.dirname, "./vr.html"),
        },
        output: {
          assetFileNames: getAssetFilename,
          codeSplitting: {
            groups: [
              {
                debugName: "i18n",
                name: (moduleId) => getManualChunk(moduleId) ?? null,
              },
            ],
          },
          strictExecutionOrder: true,
        },
      },
    },
  };
});
