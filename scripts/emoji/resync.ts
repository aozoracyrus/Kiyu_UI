export interface StoredEmoji {
  emojiId: string;
  sha256: string;
  animated: boolean;
}

export interface LocalEmoji {
  sha256: string;
  animated: boolean;
}

export type ReuploadReason = 'force' | 'art' | 'animation';

/**
 * Decide whether an application emoji must be deleted and uploaded again. The sha256 of the
 * rendered image is what keeps Discord in sync with `assets/`; without it a changed coin face
 * or a new GIF would never reach the server.
 */
export function reuploadReason(
  stored: StoredEmoji | undefined,
  local: LocalEmoji,
  force: boolean,
): ReuploadReason | null {
  if (force) return 'force';
  if (!stored) return null;
  if (stored.sha256 !== local.sha256) return 'art';
  if (stored.animated !== local.animated) return 'animation';
  return null;
}
