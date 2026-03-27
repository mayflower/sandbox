import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    test: {
      name: "unit",
      include: ["packages/*/src/**/*.test.ts"],
    },
  },
  {
    test: {
      name: "e2e-node",
      include: ["tests/e2e-node/**/*.test.ts"],
      testTimeout: 15_000,
    },
  },
  {
    test: {
      name: "integration-js",
      include: ["tests/integration-js/**/*.test.ts"],
      testTimeout: 30_000,
      fileParallelism: false,
      sequence: {
        concurrent: false,
      },
    },
  },
]);
