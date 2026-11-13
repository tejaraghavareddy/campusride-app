import { ConvexReactClient } from "convex/react";

/**
 * Convex client for the deployment written by `npx convex dev`.
 *
 * When the variable is missing the data boundary renders setup instructions;
 * there is no local or demo fallback for campus data.
 */
const rawUrl = import.meta.env.VITE_CONVEX_URL?.trim();
export const convexUrl = rawUrl && rawUrl.length > 0 ? rawUrl : null;

export const convexClient = convexUrl
  ? new ConvexReactClient(convexUrl, { unsavedChangesWarning: false })
  : null;
