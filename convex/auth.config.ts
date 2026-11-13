import type { AuthConfig } from "convex/server";

/**
 * Tells Convex to trust JWTs issued by this deployment's own auth provider.
 * `CONVEX_SITE_URL` is provided by the Convex platform at deploy time.
 */
export default {
  providers: [
    {
      domain: process.env.CONVEX_SITE_URL!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
