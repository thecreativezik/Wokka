import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages export TypeScript source; Next compiles them.
  transpilePackages: ["@wokka/contracts"],
  poweredByHeader: false,
  // Next 16.5 writes AGENTS.md files for coding agents; this repo keeps its own docs.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
