import { defineConfig } from "eslint/config";
// eslint-config-next 16 ships native flat configs, so no FlatCompat shim is needed.
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  // `next lint` skipped build output on its own; the flat config doesn't.
  {
    ignores: [".next/**", "node_modules/**", "out/**", "build/**", "next-env.d.ts"],
  },
  ...nextVitals,
  ...nextTs,
  {
    // New in eslint-config-next 16. Many components fetch data in useEffect and
    // set loading state there; that's not a bug, and refactoring every screen
    // before the derby isn't worth the risk. Re-enable in a follow-up.
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
  {
    // Tailwind loads this config as CommonJS, so require() is expected here.
    files: ["tailwind.config.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);

export default eslintConfig;
