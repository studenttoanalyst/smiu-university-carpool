/**
 * dependency-cruiser rules for ADR-02 (module boundaries) and ADR-13 (monorepo layout).
 * Run with: pnpm check:boundaries
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      comment: "Circular dependencies hide order bugs. Break the cycle (ADR-02).",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-unresolvable",
      comment: "Every import must resolve.",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "platform-no-app-modules",
      comment:
        "packages/platform is the shared base layer. It must not import apps/api domain modules (ADR-02).",
      severity: "error",
      from: { path: "^packages/platform/" },
      to: { path: "^apps/" },
    },
    {
      name: "platform-no-other-packages",
      comment:
        "packages/platform must not depend on the app-facing packages (contract, design-tokens).",
      severity: "error",
      from: { path: "^packages/platform/" },
      to: { path: "^packages/(contract|design-tokens)/" },
    },
    {
      name: "identity-access-platform-only",
      comment:
        "identity-access may only use packages/platform, never another domain module (ADR-02).",
      severity: "error",
      from: { path: "^apps/api/src/modules/identity-access/" },
      to: {
        path: "^apps/api/src/modules/",
        pathNot: "^apps/api/src/modules/identity-access/",
      },
    },
    {
      name: "places-platform-only",
      comment:
        "places may only use packages/platform, never another domain module (ADR-02).",
      severity: "error",
      from: { path: "^apps/api/src/modules/places/" },
      to: {
        path: "^apps/api/src/modules/",
        pathNot: "^apps/api/src/modules/places/",
      },
    },
    {
      name: "notifications-platform-only",
      comment:
        "notifications depends only on packages/platform, never another domain module (ADR-02).",
      severity: "error",
      from: { path: "^apps/api/src/modules/notifications/" },
      to: {
        path: "^apps/api/src/modules/",
        pathNot: "^apps/api/src/modules/notifications/",
      },
    },
    {
      name: "cross-module-public-index-only",
      comment:
        "A module may import another module only through its public index.ts (ADR-02).",
      severity: "error",
      from: { path: "^apps/api/src/modules/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/[^/]+/",
        pathNot:
          "^(apps/api/src/modules/$1/|apps/api/src/modules/[^/]+/index\\.ts$)",
      },
    },
    {
      name: "modules-no-app-shell-imports",
      comment:
        "Domain modules must not reach back into the API shell. The shell wires the modules (ADR-02).",
      severity: "error",
      from: { path: "^apps/api/src/modules/" },
      to: {
        path: "^apps/api/src/",
        pathNot: "^apps/api/src/modules/",
      },
    },
    {
      name: "no-dev-deps-in-src",
      comment: "Production code must not import dev dependencies.",
      severity: "error",
      from: {
        path: "^packages/[^/]+/src/",
        pathNot: "\\.test\\.ts$",
      },
      to: { dependencyTypes: ["npm-dev"] },
    },
  ],
  allowed: [],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: {
      path: "(^|/)(node_modules|dist|build|coverage|\\.vitest)/",
    },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
    reporterOptions: {
      dot: { collapsePattern: "node_modules/(@[^/]+/[^/]+|[^/]+)" },
    },
  },
};
