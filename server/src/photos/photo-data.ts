// Turning the stored or submitted text of a photo into bytes.

export interface Photo {
  contentType: string;
  data: Buffer;
}

// Only image types a browser can't run scripts from: photos are served from
// the app's own address, so stored HTML or SVG must never come back as such.
export const PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

const DATA_URI = /^data:([^;,]+);base64,/;

/** The bytes of a photo given as a data URI or bare base64, which is JPEG. */
export function decodePhoto(image: string): Photo | null {
  const match = DATA_URI.exec(image);
  if (!match && (image.startsWith('data:') || image.startsWith('http'))) {
    return null;
  }
  const contentType = match?.[1] ?? 'image/jpeg';
  if (!(contentType in PHOTO_TYPES)) return null;
  const data = Buffer.from(image.slice(match?.[0].length ?? 0), 'base64');
  return data.length ? { contentType, data } : null;
}

export function toDataUri({ contentType, data }: Photo): string {
  return `data:${contentType};base64,${data.toString('base64')}`;
}
