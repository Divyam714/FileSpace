/**
 * Writes or inserts a JFIF APP0 DPI header into a JPEG Blob.
 * Offsets are relative to byte 0 of the JPEG stream:
 *   0..1   : FF D8 (SOI)
 *   2..3   : FF E0 (APP0)
 *   4..5   : length (uint16 BE, >= 16)
 *   6..10  : "JFIF\0"
 *   11..12 : version (1.2)
 *   13     : units (1 = pixels per inch / DPI)
 *   14..15 : xDensity (uint16 BE)
 *   16..17 : yDensity (uint16 BE)
 *   18..19 : xThumbnail, yThumbnail
 */
export async function stampJpegDpi(blob: Blob, dpi: number): Promise<Blob> {
  const safeDpi = Math.max(1, Math.min(65535, Math.round(dpi)));
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Must start with JPEG SOI marker (FF D8)
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return blob;
  }

  const xHigh = (safeDpi >> 8) & 0xff;
  const xLow = safeDpi & 0xff;
  const yHigh = (safeDpi >> 8) & 0xff;
  const yLow = safeDpi & 0xff;

  const hasJfifApp0 =
    bytes.length >= 20 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    ((bytes[4] << 8) | bytes[5]) >= 16 &&
    bytes[6] === 0x4a && // J
    bytes[7] === 0x46 && // F
    bytes[8] === 0x49 && // I
    bytes[9] === 0x46 && // F
    bytes[10] === 0x00;

  if (hasJfifApp0) {
    const patched = new Uint8Array(bytes);
    patched[13] = 0x01; // pixels per inch
    patched[14] = xHigh;
    patched[15] = xLow;
    patched[16] = yHigh;
    patched[17] = yLow;
    return new Blob([patched], { type: 'image/jpeg' });
  }

  // Insert standard 18-byte JFIF APP0 segment immediately after SOI (FF D8)
  const jfifSegment = new Uint8Array([
    0xff, 0xe0, // APP0 marker
    0x00, 0x10, // Length = 16
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x02, // JFIF version 1.2
    0x01, // units = 1 (DPI)
    xHigh, xLow, // xDensity
    yHigh, yLow, // yDensity
    0x00, 0x00, // thumbnail 0x0
  ]);

  const output = new Uint8Array(bytes.length + jfifSegment.length);
  output.set(bytes.subarray(0, 2), 0);
  output.set(jfifSegment, 2);
  output.set(bytes.subarray(2), 2 + jfifSegment.length);

  return new Blob([output], { type: 'image/jpeg' });
}
