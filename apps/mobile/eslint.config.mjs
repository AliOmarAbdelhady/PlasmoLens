import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["ios", "android", ".expo", "dist", "node_modules"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.node, ...globals.jest, __DEV__: "readonly" } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // RULES §3 and §8: the app never processes images or runs models — it uploads the picked file
      // unchanged. No DL runtimes, and no client-side image manipulation libraries.
      "no-restricted-imports": ["error", { patterns: [
        { group: ["@tensorflow/*", "onnxruntime*", "@mediapipe/*", "tfjs*", "ml5", "brain.js", "react-native-fast-tflite", "react-native-executorch"],
          message: "No ML/DL in the apps (RULES R1–R3, §8)." },
        { group: ["expo-image-manipulator", "react-native-image-resizer", "@shopify/react-native-skia", "opencv*", "react-native-vision-camera"],
          message: "The app never processes images (RULES §3, §8)." },
      ] }],
    },
  },
);
