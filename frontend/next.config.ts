import type { NextConfig } from "next";

// On in `next dev`; in builds only when NEXT_PUBLIC_DEV_VIEW=true (opt-in preview).
const devViewOn =
  process.env.NEXT_PUBLIC_DEV_VIEW === "true" ||
  (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEV_VIEW !== "false");
const devViewAliases: Record<string, string> = devViewOn
  ? {}
  : { "@/dev-view/mount": "./dev-view/disabled.tsx", "@/dev-view/header-button": "./dev-view/disabled.tsx" };

const nextConfig: NextConfig = {
  // Developer View (docs/DEVELOPER_VIEW.md): the flag is always defined, and when the
  // view is off its two entry points resolve to a stub that renders nothing, so
  // production builds contain none of its code or data.
  env: { NEXT_PUBLIC_DEV_VIEW: process.env.NEXT_PUBLIC_DEV_VIEW ?? "" },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    resolveAlias: devViewAliases,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
