/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional Google Maps JavaScript API key. Without it the map falls back to a schematic preview. */
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  /** Convex deployment URL, written by `npx convex dev`. */
  readonly VITE_CONVEX_URL?: string;
  /** GPS publishing interval in milliseconds (5000–60000, default 15000). */
  readonly VITE_LOCATION_UPDATE_INTERVAL_MS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
