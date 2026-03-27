import { defineConfig } from "tsup";
import type { Plugin } from "esbuild";

const externalizeUrls: Plugin = {
  name: "externalize-runtime-urls",
  setup(build) {
    build.onResolve({ filter: /^\/deps\// }, (args) => ({
      path: args.path,
      external: true,
    }));
    build.onResolve({ filter: /^https:\/\// }, (args) => ({
      path: args.path,
      external: true,
    }));
  },
};

export default defineConfig({
  entry: ["src/worker.ts"],
  format: ["esm"],
  outDir: "dist",
  splitting: false,
  bundle: true,
  noExternal: [/@wasm-sandbox\/.*/],
  external: ["pyodide"],
  platform: "browser",
  esbuildPlugins: [externalizeUrls],
});
