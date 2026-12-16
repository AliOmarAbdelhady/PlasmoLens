import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "src/routeTree.gen.ts", "test-results", "playwright-report"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // RULES §8: the apps never process images or run models. Keep DL/ML runtimes out.
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@tensorflow/*", "onnxruntime*", "@mediapipe/*", "tfjs*", "ml5", "brain.js"],
          message: "No ML/DL in the apps (RULES R1–R3, §8)." },
      ] }],
    },
  },
);
