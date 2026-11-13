import { describe, expect, test } from "vitest";

import {
  easeOutCubic,
  formatLocationAge,
  interpolatePosition,
  isLocationStale,
  resolveTrackingFreshness,
  STALE_AFTER_MS,
} from "./live-tracking";

describe("location staleness", () => {
  test("is fresh until the threshold and stale after it", () => {
    const now = 1_000_000;
    expect(isLocationStale(now - STALE_AFTER_MS, now)).toBe(false);
    expect(isLocationStale(now - STALE_AFTER_MS - 1, now)).toBe(true);
    expect(isLocationStale(null, now)).toBe(true);
    expect(isLocationStale(undefined, now)).toBe(true);
  });

  test("never reports a finished trip as live", () => {
    const now = 50_000;
    expect(
      resolveTrackingFreshness({ updatedAt: now - 1_000, now, tripStatus: "in_transit" }),
    ).toBe("live");
    expect(
      resolveTrackingFreshness({ updatedAt: now - 60_000, now, tripStatus: "in_transit" }),
    ).toBe("stale");
    expect(
      resolveTrackingFreshness({ updatedAt: now - 1_000, now, tripStatus: "completed" }),
    ).toBe("not-running");
    expect(resolveTrackingFreshness({ updatedAt: null, now, tripStatus: "scheduled" })).toBe(
      "unavailable",
    );
  });

  test("formats ages for the last-updated label", () => {
    expect(formatLocationAge(0)).toBe("just now");
    expect(formatLocationAge(12_000)).toBe("12s ago");
    expect(formatLocationAge(180_000)).toBe("3 min ago");
    expect(formatLocationAge(7_200_000)).toBe("2 hr ago");
  });
});

describe("marker animation", () => {
  test("eases out and lands exactly on the new fix", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    const from = { lat: 12.9, lng: 77.6 };
    const to = { lat: 13.0, lng: 77.7 };
    expect(interpolatePosition(from, to, 0)).toEqual(from);
    expect(interpolatePosition(from, to, 1)).toEqual(to);
    expect(interpolatePosition(from, to, 0.5).lat).toBeCloseTo(12.95);
  });
});
