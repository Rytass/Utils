// Mock for file-type v22 for Jest testing
const fileTypeFromBuffer = async buffer => {
  // Basic magic number detection for common file types
  if (!buffer || buffer.length < 4) {
    return undefined;
  }

  const bytes = buffer instanceof Buffer ? buffer : new Uint8Array(buffer);

  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return { ext: 'gif', mime: 'image/gif' };
  }

  // WebP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  // Default fallback - return undefined for unknown file types (like original file-type)
  return undefined;
};

const fileTypeFromStream = async stream => {
  // Mock implementation for web streams (file-type v22) - read just enough to detect the file type
  const reader = stream.getReader();
  const chunks = [];
  let totalLength = 0;

  while (totalLength < 32) {
    const { done, value } = await reader.read();

    if (done) break;

    chunks.push(value);
    totalLength += value.length;
  }

  await reader.cancel();

  return chunks.length > 0 ? fileTypeFromBuffer(Buffer.concat(chunks).subarray(0, 32)) : undefined;
};

const FileTypeResult = {};

module.exports = {
  fileTypeFromBuffer,
  fileTypeFromStream,
  FileTypeResult,
};
