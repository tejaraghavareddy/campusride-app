import { httpRouter } from "convex/server";

import { auth } from "./auth";

const http = httpRouter();

// Serves /api/auth/* — sign-in, sign-out, token refresh and password reset.
auth.addHttpRoutes(http);

export default http;
