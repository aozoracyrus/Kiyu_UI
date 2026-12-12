/**
 * Decide whether an application emoji must be deleted and uploaded again. The sha256 of the
 * rendered image is what keeps Discord in sync with `assets/`; without it a changed coin face
 * or a new GIF would never reach the server.
 */ export function reuploadReason(stored, local, force) {
    if (force) return 'force';
    if (!stored) return null;
    if (stored.sha256 !== local.sha256) return 'art';
    if (stored.animated !== local.animated) return 'animation';
    return null;
}
