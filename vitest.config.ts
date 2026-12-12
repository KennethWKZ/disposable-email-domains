import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import * as path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@root": path.resolve(__dirname, "./src"),
      "@configs": path.resolve(__dirname, "./configs"),
    },
  },
  plugins: [
    {
      // Bun and bunup import .txt files as strings; give Vite the same behaviour.
      name: "text-loader",
      enforce: "pre",
      load(id) {
        if (id.endsWith(".txt")) {
          return `export default ${JSON.stringify(readFileSync(id, "utf-8"))};`;
        }
      },
    },
  ],
  test: {
    server: {
      sourcemap: "inline",
    },
    fileParallelism: true,
    benchmark: {
      include: ["./benchmarks/**/*.bench.ts"],
    },
    typecheck: {
      enabled: true,
      checker: "vue-tsc",
      ignoreSourceErrors: true,
      tsconfig: path.resolve(process.cwd(), "./tsconfig.json"),
    },
    coverage: {
      all: false,
      clean: true,
      provider: "v8",
      cleanOnRerun: true,
      reportOnFailure: true,
      include: ["**/src/**"],
      ignoreEmptyLines: true,
      exclude: [
        "**/src/**/*.spec.ts",
        "**/src/**/*.test.ts",
        "**/src/**/*.bench.ts",
        "**/src/**/*.d.ts",
        "**/src/**/*.config.ts",
        "**/src/**/index.ts",
      ],
      processingConcurrency: 4,
      experimentalAstAwareRemapping: true,
      reporter: ["clover", "json", "html", "html-spa"],
      reportsDirectory: path.resolve(__dirname, "./coverage"),
    },
    globals: true,
    isolate: true,
    update: true,
    printConsoleTrace: true,
    pool: "vmForks",
    poolOptions: {
      vmForks: {
        singleFork: true,
        memoryLimit: "2GB",
        minForks: 1,
        maxForks: 4,
        isolate: true,
      },
    },
  },
});
