import { describe, expect, test } from "vitest";

import { urlBase64ToUint8Array } from "./push";

describe("VAPID key decoding", () => {
  test("decodes base64url with missing padding", () => {
    // "AQAB" is the DER prefix for an uncompressed P-256 key.
    expect(Array.from(urlBase64ToUint8Array("AQAB"))).toEqual([1, 0, 1]);
    // URL-safe characters are normalised to standard base64.
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });
});
