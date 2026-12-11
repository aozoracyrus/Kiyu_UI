export interface EmojiUploadPayload {
  headers: Record<string, string>;
  body: string;
}

/** Discord's application-emoji endpoint only accepts JSON with a base64 data URI. */
export function emojiUploadPayload(name: string, png: Buffer): EmojiUploadPayload {
  return {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, image: `data:image/png;base64,${png.toString('base64')}` }),
  };
}
