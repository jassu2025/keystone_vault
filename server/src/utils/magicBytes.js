/**
 * Verify that the uploaded buffer's magic bytes match its declared MIME type.
 * Prevents clients from spoofing Content-Type (e.g. HTML/JS disguised as PDF).
 */
export function hasValidMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return false;
  }

  switch (mimeType) {
    case 'application/pdf':
      return buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF';
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/jpeg':
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'text/plain':
      return !buffer.includes(0x00);
    default:
      return false;
  }
}
