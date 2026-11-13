/**
 * Loads the Google Maps JavaScript API once per session.
 *
 * Set `VITE_GOOGLE_MAPS_API_KEY` (Google Cloud → APIs & Services → Credentials,
 * with "Maps JavaScript API" enabled) to render real map imagery. Without a key
 * the app renders a schematic route preview instead of a broken map.
 */
export const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

let loaderPromise: Promise<typeof google.maps> | null = null;

export function loadGoogleMaps(apiKey: string): Promise<typeof google.maps> {
  if (loaderPromise) return loaderPromise;

  loaderPromise = new Promise<typeof google.maps>((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Google Maps can only load in the browser"));
      return;
    }
    if (window.google?.maps) {
      resolve(window.google.maps);
      return;
    }

    const callbackName = "__campusRideMapsReady";
    (window as unknown as Record<string, unknown>)[callbackName] = () => {
      delete (window as unknown as Record<string, unknown>)[callbackName];
      resolve(window.google.maps);
    };

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&callback=${callbackName}&loading=async`;
    script.async = true;
    script.defer = true;
    script.onerror = () => reject(new Error("Failed to load the Google Maps script"));
    document.head.appendChild(script);
  });

  return loaderPromise;
}
