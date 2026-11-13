import { AlertTriangle, Loader2, LocateFixed, Satellite } from "lucide-react";
import * as React from "react";

import { RouteMap } from "@/components/map/route-map";
import type { RouteStop } from "@/data/types";
import { googleMapsApiKey, loadGoogleMaps } from "@/lib/google-maps";
import {
  easeOutCubic,
  interpolatePosition,
  MARKER_ANIMATION_MS,
  type LatLng,
} from "@/lib/live-tracking";
import { cn } from "@/lib/utils";

export interface LiveMapStop {
  id: string;
  name: string;
  order: number;
  lat: number;
  lng: number;
  isPickup?: boolean;
}

export interface LiveBus {
  lat: number;
  lng: number;
  heading?: number | null;
  speedKmph?: number | null;
}

interface LiveBusMapProps {
  stops: LiveMapStop[];
  /** Route geometry from Convex; falls back to the stop order when empty. */
  path?: LatLng[];
  bus: LiveBus | null;
  /** True when the last fix is old, missing, or the trip has ended. */
  stale: boolean;
  busLabel?: string;
  className?: string;
}

const BUS_ICON_PATH = "M12 2 4 14h6l-2 8 10-14h-6l2-8z";

/**
 * Full-size Google Map for the student tracking screen.
 *
 * - Draws the route polyline, stop markers and a highlighted pickup marker.
 * - Animates the bus marker between Convex fixes with cubic easing instead of
 *   jumping, and rotates it to the reported heading.
 * - Mutes the marker and labels the GPS as unavailable when the fix is stale.
 * - Provides a recenter control and falls back to the schematic route preview
 *   when no Maps API key is configured or the script fails.
 */
export function LiveBusMap({
  stops,
  path = [],
  bus,
  stale,
  busLabel,
  className,
}: LiveBusMapProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<google.maps.Map | null>(null);
  const mapsRef = React.useRef<typeof google.maps | null>(null);
  const busMarkerRef = React.useRef<google.maps.Marker | null>(null);
  const busPositionRef = React.useRef<LatLng | null>(null);
  const routeBoundsRef = React.useRef<google.maps.LatLngBounds | null>(null);
  const animationRef = React.useRef<number | null>(null);

  const [status, setStatus] = React.useState<"loading" | "ready" | "error" | "no-key">(
    googleMapsApiKey ? "loading" : "no-key",
  );

  // Create the map once; live bus updates are handled by the effect below.
  React.useEffect(() => {
    if (!googleMapsApiKey) {
      setStatus("no-key");
      return;
    }
    let disposed = false;

    loadGoogleMaps(googleMapsApiKey)
      .then((maps) => {
        if (disposed || !containerRef.current) return;
        mapsRef.current = maps;

        const map = new maps.Map(containerRef.current, {
          center: bus ? { lat: bus.lat, lng: bus.lng } : { lat: stops[0]?.lat ?? 0, lng: stops[0]?.lng ?? 0 },
          zoom: 13,
          disableDefaultUI: true,
          zoomControl: false,
          fullscreenControl: false,
          streetViewControl: false,
          mapTypeControl: false,
          clickableIcons: false,
          gestureHandling: "greedy",
          styles: [
            { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
            { featureType: "transit", elementType: "labels", stylers: [{ visibility: "off" }] },
          ],
        });
        mapRef.current = map;

        const points: LatLng[] =
          path.length > 1
            ? path
            : stops.map((stop) => ({ lat: stop.lat, lng: stop.lng }));

        if (points.length > 1) {
          new maps.Polyline({
            map,
            path: points,
            strokeColor: "#059669",
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
        }

        stops.forEach((stop) => {
          new maps.Marker({
            map,
            position: { lat: stop.lat, lng: stop.lng },
            title: `${stop.name} · stop ${stop.order}`,
            zIndex: stop.isPickup ? 6 : 4,
            icon: {
              path: maps.SymbolPath.CIRCLE,
              scale: stop.isPickup ? 10 : 6,
              fillColor: stop.isPickup ? "#0b1f18" : "#059669",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: stop.isPickup ? 3 : 2,
            },
            label: stop.isPickup
              ? { text: "P", color: "#ffffff", fontSize: "10px", fontWeight: "700" }
              : undefined,
          });
        });

        if (bus) {
          busPositionRef.current = { lat: bus.lat, lng: bus.lng };
          busMarkerRef.current = new maps.Marker({
            map,
            position: { lat: bus.lat, lng: bus.lng },
            title: busLabel ?? "Your bus",
            zIndex: 12,
            icon: busIcon(maps, stale, bus.heading ?? 0),
          });
        }

        const bounds = new maps.LatLngBounds();
        points.forEach((point) => bounds.extend(point));
        stops.forEach((stop) => bounds.extend({ lat: stop.lat, lng: stop.lng }));
        if (bus) bounds.extend({ lat: bus.lat, lng: bus.lng });
        if (points.length || stops.length) {
          map.fitBounds(bounds, 56);
          routeBoundsRef.current = bounds;
        }

        setStatus("ready");
      })
      .catch(() => {
        if (!disposed) setStatus("error");
      });

    return () => {
      disposed = true;
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      busMarkerRef.current?.setMap(null);
      busMarkerRef.current = null;
      busPositionRef.current = null;
      mapRef.current = null;
      mapsRef.current = null;
    };
    // The route and bus are handled by the effects below; the map itself is created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move the marker smoothly to each new fix, and mute it when stale.
  React.useEffect(() => {
    const maps = mapsRef.current;
    if (!maps || status !== "ready") return;

    if (!busMarkerRef.current) {
      if (!bus) return;
      busPositionRef.current = { lat: bus.lat, lng: bus.lng };
      busMarkerRef.current = new maps.Marker({
        map: mapRef.current,
        position: { lat: bus.lat, lng: bus.lng },
        title: busLabel ?? "Your bus",
        zIndex: 12,
        icon: busIcon(maps, stale, bus.heading ?? 0),
      });
      return;
    }

    if (!bus) {
      busMarkerRef.current.setMap(null);
      busMarkerRef.current = null;
      busPositionRef.current = null;
      return;
    }

    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    const marker = busMarkerRef.current;
    const from = busPositionRef.current ?? { lat: bus.lat, lng: bus.lng };
    const to = { lat: bus.lat, lng: bus.lng };
    const startedAt = performance.now();

    marker.setIcon(busIcon(maps, stale, bus.heading ?? 0));
    marker.setTitle(busLabel ?? "Your bus");

    const step = (frameTime: number) => {
      const progress = Math.min(1, (frameTime - startedAt) / MARKER_ANIMATION_MS);
      const next = interpolatePosition(from, to, easeOutCubic(progress));
      marker.setPosition(next);
      if (progress < 1) {
        animationRef.current = requestAnimationFrame(step);
      } else {
        busPositionRef.current = to;
        animationRef.current = null;
      }
    };

    animationRef.current = requestAnimationFrame(step);

    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      busPositionRef.current = to;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bus?.lat, bus?.lng, bus?.heading, stale, status]);

  const recenter = React.useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const position = busPositionRef.current ?? (bus ? { lat: bus.lat, lng: bus.lng } : null);
    if (position) {
      map.panTo(position);
      map.setZoom(Math.max(map.getZoom() ?? 13, 15));
      return;
    }
    if (routeBoundsRef.current) map.fitBounds(routeBoundsRef.current, 56);
  }, [bus]);

  const fallbackStops: RouteStop[] = stops.map((stop) => ({
    id: stop.id,
    routeId: "",
    name: stop.name,
    landmark: "",
    order: stop.order,
    morningTime: "",
    eveningTime: "",
    lat: stop.lat,
    lng: stop.lng,
    studentsCount: 0,
  }));

  if (status === "no-key" || status === "error") {
    return (
      <div className={cn("relative size-full overflow-hidden", className)}>
        <RouteMap
          stops={fallbackStops}
          bus={bus ? { lat: bus.lat, lng: bus.lng, label: busLabel } : undefined}
          height="100%"
          className="rounded-none border-0"
        />
        <div className="pointer-events-none absolute inset-x-3 top-20 flex items-start gap-2 rounded-xl border border-amber-200 bg-white/95 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900 shadow-sm backdrop-blur">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {status === "no-key"
              ? "Google Maps is not configured. Set VITE_GOOGLE_MAPS_API_KEY to show street imagery — this is the schematic route fallback."
              : "Google Maps could not load. Showing the schematic route fallback."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative size-full overflow-hidden bg-[#e8efe9]", className)}>
      <div ref={containerRef} className="absolute inset-0" aria-label="Live bus map" />

      {status === "loading" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#eef4ef] text-xs text-ink-muted">
          <Loader2 className="size-5 animate-spin text-brand-600" />
          Loading Google Maps…
        </div>
      ) : null}

      {stale ? (
        <div className="pointer-events-none absolute bottom-4 left-3 flex items-center gap-1.5 rounded-full border border-rose-200 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-rose-700 shadow-sm backdrop-blur">
          <Satellite className="size-3.5" /> GPS unavailable
        </div>
      ) : null}

      <button
        type="button"
        onClick={recenter}
        aria-label="Recenter map on the bus"
        title="Recenter on the bus"
        className="absolute bottom-24 right-3 z-10 flex size-11 items-center justify-center rounded-full border border-hairline bg-white text-ink shadow-lifted transition-colors hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:bottom-4"
      >
        <LocateFixed className="size-5" />
      </button>
    </div>
  );
}

function busIcon(
  maps: typeof google.maps,
  stale: boolean,
  heading: number,
): google.maps.Symbol {
  return {
    path: BUS_ICON_PATH,
    scale: 1.6,
    rotation: Number.isFinite(heading) ? heading : 0,
    anchor: new maps.Point(12, 12),
    fillColor: stale ? "#94a3b8" : "#047857",
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 1.5,
  };
}
