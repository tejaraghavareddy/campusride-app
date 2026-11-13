/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as authz from "../authz.js";
import type * as bootstrap from "../bootstrap.js";
import type * as demo from "../demo.js";
import type * as eta from "../eta.js";
import type * as etaShared from "../etaShared.js";
import type * as geofence from "../geofence.js";
import type * as http from "../http.js";
import type * as invitations from "../invitations.js";
import type * as lib from "../lib.js";
import type * as liveLocations from "../liveLocations.js";
import type * as notifications from "../notifications.js";
import type * as overview from "../overview.js";
import type * as password from "../password.js";
import type * as passwordPolicy from "../passwordPolicy.js";
import type * as passwordReset from "../passwordReset.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as routes from "../routes.js";
import type * as studentTracking from "../studentTracking.js";
import type * as trips from "../trips.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";
import type * as vehicles from "../vehicles.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  auth: typeof auth;
  authz: typeof authz;
  bootstrap: typeof bootstrap;
  demo: typeof demo;
  eta: typeof eta;
  etaShared: typeof etaShared;
  geofence: typeof geofence;
  http: typeof http;
  invitations: typeof invitations;
  lib: typeof lib;
  liveLocations: typeof liveLocations;
  notifications: typeof notifications;
  overview: typeof overview;
  password: typeof password;
  passwordPolicy: typeof passwordPolicy;
  passwordReset: typeof passwordReset;
  push: typeof push;
  pushNode: typeof pushNode;
  routes: typeof routes;
  studentTracking: typeof studentTracking;
  trips: typeof trips;
  users: typeof users;
  validators: typeof validators;
  vehicles: typeof vehicles;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
