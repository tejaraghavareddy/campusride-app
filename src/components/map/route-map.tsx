import { Navigation } from "lucide-react";
import * as React from "react";

import { CAMPUS_LOCATION } from "@/data/mock";
import type { RouteStop } from "@/data/types";
import { googleMapsApiKey, loadGoogleMaps } from "@/lib/google-maps";
import { cn } from "@/lib/utils";

export interface BusPoint {
  lat: number;
  lng: number;
  label?: string;
  speedKmph?: number;
}

interface RouteMapProps {
  stops: RouteStop[];
  bus?: BusPoint;
  height?: string;
  className?: string;
  showLegend?: boolean;
}

/**
 * Renders the assigned route on Google Maps when an API key is configured,
 * otherwise a schematic preview built from the same stop coordinates.
 */
export function RouteMap({ stops, bus, height = "320px", className, showLegend = true }: RouteMapProps) {
  const [failed, setFailed] = React.useState(false);
  const ordered = React.useMemo(() => [...stops].sort((a, b) => a.order - b.order), [stops]);
  const useGoogle = Boolean(googleMapsApiKey) && !failed;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-hairline bg-brand-50/40",
        className,
      )}
      style={{ height }}
    >
      {useGoogle ? (
        <GoogleRouteMap stops={ordered} bus={bus} onError={() => setFailed(true)} />
      ) : (
        <SchematicMap stops={ordered} bus={bus} />
      )}

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-hairline bg-white/95 px-2.5 py-1 text-[11px] font-medium text-ink-soft shadow-sm backdrop-blur">
          {useGoogle ? "Google Maps" : "Schematic route preview"}
        </span>
        {bus ? (
          <span className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-brand-700 shadow-sm backdrop-blur">
            <span className="size-1.5 animate-pulse rounded-full bg-brand-500" />
            Bus R-{ordered.length ? "" : ""}
            last reported position
          </span>
        ) : null}
      </div>

      {showLegend ? (
        <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-full border border-hairline bg-white/95 px-3 py-1.5 text-[11px] text-ink-soft shadow-sm backdrop-blur">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-600" /> Stop
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-ink" /> Campus
          </span>
          {bus ? (
            <span className="flex items-center gap-1.5">
              <Navigation className="size-3 text-brand-700" /> Bus
            </span>
          ) : null}
        </div>
      ) : null}

      {!useGoogle ? (
        <p className="pointer-events-none absolute bottom-3 right-3 max-w-[46%] text-right text-[10px] leading-tight text-ink-muted">
          Add VITE_GOOGLE_MAPS_API_KEY to render street imagery
        </p>
      ) : null}
    </div>
  );
}

function SchematicMap({ stops, bus }: { stops: RouteStop[]; bus?: BusPoint }) {
  if (stops.length === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#f2f8f4] px-6 text-center text-xs text-ink-muted">
        No pickup stops exist for this route yet.
      </div>
    );
  }

  const all = [
    ...stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    { lat: CAMPUS_LOCATION.lat, lng: CAMPUS_LOCATION.lng },
  ];
  if (bus) all.push({ lat: bus.lat, lng: bus.lng });

  const lats = all.map((point) => point.lat);
  const lngs = all.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = Math.max(maxLat - minLat, 0.0001);
  const lngSpan = Math.max(maxLng - minLng, 0.0001);

  const project = (lat: number, lng: number) => ({
    x: 8 + ((lng - minLng) / lngSpan) * 84,
    y: 88 - ((lat - minLat) / latSpan) * 76,
  });

  const points = stops.map((stop) => ({ ...project(stop.lat, stop.lng), stop }));
  const campus = project(CAMPUS_LOCATION.lat, CAMPUS_LOCATION.lng);
  const path = [...points, { ...campus, stop: undefined }];
  const polyline = path.map((point) => `${point.x},${point.y}`).join(" ");
  const busPoint = bus ? project(bus.lat, bus.lng) : null;

  return (
    <div className="absolute inset-0 grid-lines bg-[#f2f8f4]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full">
        <g stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.95">
          <path d="M-2 24 H102" />
          <path d="M-2 62 H102" />
          <path d="M22 -2 V102" />
          <path d="M71 -2 V102" />
        </g>
        <g stroke="#dfe9e3" strokeWidth="1.1" fill="none">
          <path d="M-2 24 H102" />
          <path d="M-2 62 H102" />
          <path d="M22 -2 V102" />
          <path d="M71 -2 V102" />
          <rect x="34" y="30" width="18" height="12" rx="2" fill="#e8f1ec" stroke="none" />
          <rect x="54" y="70" width="12" height="14" rx="2" fill="#e8f1ec" stroke="none" />
        </g>
        <polyline
          points={polyline}
          fill="none"
          stroke="#059669"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={polyline}
          fill="none"
          stroke="#a7f3d0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.5"
        />
        <polyline
          points={polyline}
          fill="none"
          stroke="#059669"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="absolute inset-0">
        {points.map((point) => (
          <span
            key={point.stop.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
          >
            <span className="block size-3 rounded-full border-2 border-white bg-brand-600 shadow-sm" />
            <span className="absolute left-4 top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-ink-soft shadow-sm sm:block">
              {point.stop.name}
            </span>
          </span>
        ))}

        <span
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${campus.x}%`, top: `${campus.y}%` }}
        >
          <span className="flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-[10px] font-semibold text-white shadow-md">
            <span className="size-1.5 rounded-full bg-brand-300" />
            Campus
          </span>
        </span>

        {busPoint ? (
          <span
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${busPoint.x}%`, top: `${busPoint.y}%` }}
          >
            <span className="relative flex size-8 items-center justify-center">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-500/20" />
              <span className="relative flex size-7 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg ring-2 ring-white">
                <Navigation className="size-3.5" />
              </span>
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

function GoogleRouteMap({
  stops,
  bus,
  onError,
}: {
  stops: RouteStop[];
  bus?: BusPoint;
  onError: () => void;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    let disposed = false;
    const apiKey = googleMapsApiKey;
    if (!apiKey) return;

    loadGoogleMaps(apiKey)
      .then((maps) => {
        if (disposed || !containerRef.current) return;

        const map = new maps.Map(containerRef.current, {
          center: { lat: CAMPUS_LOCATION.lat, lng: CAMPUS_LOCATION.lng },
          zoom: 12,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          mapTypeControl: false,
          fullscreenControl: false,
          streetViewControl: false,
          styles: [
            { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
            { featureType: "transit", elementType: "labels", stylers: [{ visibility: "off" }] },
          ],
        });

        const path = [
          ...stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
          { lat: CAMPUS_LOCATION.lat, lng: CAMPUS_LOCATION.lng },
        ];

        new maps.Polyline({
          map,
          path,
          strokeColor: "#059669",
          strokeOpacity: 0.9,
          strokeWeight: 5,
        });

        stops.forEach((stop) => {
          new maps.Marker({
            map,
            position: { lat: stop.lat, lng: stop.lng },
            title: `${stop.name} · ${stop.morningTime}`,
            icon: {
              path: maps.SymbolPath.CIRCLE,
              scale: 6,
              fillColor: "#059669",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 2,
            },
          });
        });

        new maps.Marker({
          map,
          position: { lat: CAMPUS_LOCATION.lat, lng: CAMPUS_LOCATION.lng },
          title: CAMPUS_LOCATION.name,
          icon: {
            path: maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: "#0b1f18",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          },
        });

        if (bus) {
          new maps.Marker({
            map,
            position: { lat: bus.lat, lng: bus.lng },
            title: bus.label ?? "Bus position",
            zIndex: 10,
            icon: {
              path: "M12 2 4 14h6l-2 8 10-14h-6l2-8z",
              scale: 1.4,
              fillColor: "#047857",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 1,
              anchor: new maps.Point(12, 12),
            },
          });
        }

        const bounds = new maps.LatLngBounds();
        path.forEach((point) => bounds.extend(point));
        if (bus) bounds.extend({ lat: bus.lat, lng: bus.lng });
        map.fitBounds(bounds, 48);
      })
      .catch(() => {
        if (!disposed) onError();
      });

    return () => {
      disposed = true;
    };
  }, [stops, bus, onError]);

  return <div ref={containerRef} className="absolute inset-0" aria-label="Route map" />;
}
