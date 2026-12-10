# Emoji asset attribution

All emoji PNGs in `assets/emojis/png/` are downloaded by `scripts/sync-emojis.ts` from
open-licensed sources. No artwork from OwO, Noctaly, BoltBot, or any other bot/server is used.

## Primary source — Twemoji (jdecked fork)

- Project: https://github.com/jdecked/twemoji
- Artwork license: **CC-BY 4.0** (https://creativecommons.org/licenses/by/4.0/)
- Code license: MIT
- URL pattern: `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/{codepoint}.png`
- Copyright: Twitter, Inc and other contributors.

## Fallback source — OpenMoji

- Project: https://github.com/hfg-gmuend/openmoji
- Artwork license: **CC-BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/)
- URL pattern: `https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/618x618/{CODEPOINT_UPPER}.png`
- Copyright: OpenMoji contributors.

## Notes

- Each file records its actual source in `assets/emojis/generated.json`.
- Attribution must remain in the repository for as long as the assets are shipped.
