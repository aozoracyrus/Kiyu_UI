export interface EmojiUploadPayload {
  headers: Record<string, string>;
  body: string;
}

/** Discord's application-emoji endpoint only accepts JSON with a base64 data URI. */
export function emojiUploadPayload(
  name: string,
  image: Buffer,
  mime = 'image/png',
): EmojiUploadPayload {
  return {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, image: `data:${mime};base64,${image.toString('base64')}` }),
  };
}
