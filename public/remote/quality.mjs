// UTF-8 JSON contains the base64 image, then the encrypted envelope is
// base64 again. Leave space for the tag and the rest of the snapshot.
export const frameBytes = 1350000;
export const envelopeLimit = 2450000;
export const maxEdge = 4096;
export const maxPixels = 4096 * 2304;

export function fitSource(width, height) {
  const scale = Math.min(1, maxEdge / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}
