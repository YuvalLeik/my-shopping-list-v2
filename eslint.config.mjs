import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated service worker bundle (built from app/sw.ts).
    "public/sw.js",
    // Other Claude Code sessions' worktrees.
    ".claude/**",
    // Chrome extension + phone bookmark script: plain browser scripts,
    // checked by extension/shufersal-cart/*.test.cjs.
    "extension/**",
    "public/shufersal-fill.js",
  ]),
  {
    // New React Compiler rules shipped with eslint-config-next 16.4. They flag
    // patterns that predate the upgrade (setState in effects, etc.), so they
    // warn for now instead of failing CI; tighten once the code is cleaned up.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
    },
  },
]);

export default eslintConfig;
