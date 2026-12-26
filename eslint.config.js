import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Matches ../<feature>/<file> except its index.ts, and its schema.ts for tables that refer to each other. */
const featureInternals = {
  regex: "^\\.\\./(?!\\.\\.)[^/]+/(?!(?:index|schema)\\.ts$)",
  message: "Import other features through their index.ts.",
};

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/routeTree.gen.ts", "apps/api/drizzle/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["scripts/**", "apps/api/**", "*.js"],
    languageOptions: { globals: globals.node },
  },
  // How the API stays easy to add to; see "Adding a feature" in README.md.
  {
    files: ["apps/api/src/modules/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [featureInternals] }],
    },
  },
  {
    files: ["apps/api/src/modules/*/{routes,service}.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            featureInternals,
            { regex: "/schema\\.ts$|^drizzle-orm", message: "Database queries belong in the feature's repository.ts." },
          ],
        },
      ],
    },
  },
  {
    files: ["apps/api/src/{core,http,infra,ai}/**"],
    ignores: ["apps/api/src/infra/db/{schema,owner}.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "/modules/", message: "Shared code can't depend on a feature." }] },
      ],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: globals.browser },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
);
