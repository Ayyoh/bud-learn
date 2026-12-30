import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Matches ../<feature>/<file> except its index.ts, and its schema.ts for tables that refer to each other. */
const featureInternals = {
  regex: "^\\.\\./(?!\\.\\.)[^/]+/(?!(?:index|schema)\\.ts$)",
  message: "Import other features through their index.ts.",
};

/** The same rule for the website: @/features/<feature>, and nothing inside it. */
const webFeatureInternals = {
  regex: "^@/features/[^/]+/",
  message: "Import other features through their index.ts, as @/features/<feature>.",
};
/** What a layer of the website may not import, on top of that. */
const webLayer = (files, ...patterns) => ({
  files: files.map((folder) => `apps/web/src/${folder}/**`),
  // Tests may open a whole page through the route tree.
  rules: { "no-restricted-imports": ["error", { patterns: [webFeatureInternals, ...patterns] }] },
});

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
      "no-restricted-imports": ["error", { patterns: [webFeatureInternals] }],
    },
  },
  webLayer(
    ["features"],
    { regex: "^\\.\\./", message: "Import other features as @/features/<feature>." },
    { regex: "^@/(app|routes)/", message: "A feature can't depend on the pages around it." },
  ),
  webLayer(["components", "lib"], { regex: "^(@|\\.\\.)/(features|app|routes)/", message: "Shared code can't depend on a feature." }),
  webLayer(["routes"], { regex: "^@/lib/api$", message: "Loading and changing data belongs in a feature." }),
);
