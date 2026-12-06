import "server-only";
import type { AppConfig } from "@wokka/contracts";
import { cache } from "react";
import { api } from "./api.server";

/** Public app settings from the API, chiefly whether demo mode is on. Fails closed. */
export const loadConfig = cache(async (): Promise<AppConfig> => {
  try {
    return await api("config");
  } catch {
    return { demoMode: false, demo: null };
  }
});
