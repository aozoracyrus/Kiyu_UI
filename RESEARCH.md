# RESEARCH.md — Phase R live research (audit trail)

Date checked: 2026-12-10 (UTC). Bot renamed from the spec's "KorchiBOT" to **Kiyu UI** per the
product owner; currency stays **kcoin**. Everything else follows SPEC.md.

Method: `curl` against live sites, the npm registry, and Discord/Gemini docs; CDN `HEAD` checks for
emoji assets. Nothing below is claimed verified unless a source was actually fetched in this phase.

## Unverified assumptions (read first)

- The three reference products (Noctaly, OwO, BoltBot) are treated as *feature inspiration only*.
  No proprietary artwork, code, or copy is reused. Where their live details were unreachable
  (Noctaly returns HTTP 403 to `curl`), this spec's defaults win, as §0.9 / §26 mandate.
- Gemini pricing/quotas change frequently. We never hardcode prices; the owner sets
  `AI_GLOBAL_DAILY_TOKEN_BUDGET` from the current pricing page.

## DISCREPANCY / adaptation

1. **Noto Emoji PNG mirror is unreachable.** The spec's FALLBACK 1
   (`raw.githubusercontent.com/googlefonts/noto-emoji/main/png/128/emoji_u1f4b0.png`) returns **404**
   (tried `png/128`, `png/72`, and jsDelivr mirror). Adaptation: primary = Twemoji (jsDelivr),
   fallback = **OpenMoji** (verified 200), then unicode. Recorded below (R17).
2. **CV2 text cap is per-message, not per-component.** Docs state the *total* character count of
   all TextDisplay components in a message may reach **4000**. Adaptation: `splitTextForCV2`
   uses 3800 per message and the card helper budgets the whole message, not each TextDisplay (R11).

## Findings

### NOCTALY
- R1 — Module list: ❌ unreachable (https://noctaly.com → HTTP 403 to curl). Status: ⚠️ partial.
  Kept the spec's dossier (leveling flagship, moderation, logs, welcome, reaction roles, custom
  commands, tickets, suggestions, giveaways, automod, counters). Spec impact: keep default
  (we only build leveling + moderation + logs in MVP).
- R2 — Leveling mechanics: ⚠️ not verifiable live. Kept spec defaults (15–25 XP, 60s cooldown,
  curve `5L²+50L+100`, announce modes, role rewards, per-role multipliers, ignore lists).
  Spec impact: keep default.
- R3 — Moderation model: ⚠️ not verifiable live. Kept numbered per-guild cases, `10m/2h/1d/1w`
  durations, 28-day timeout cap, mod-log cards. Spec impact: keep default.

### OWO BOT
- R4 — Gambling inventory: ⚠️ partial. https://owobot.com reachable (200) but the command listing
  is JS-rendered and not readable via curl. Kept spec defaults: `coinflip`, `slots`, `blackjack`,
  bet keywords `all`/`half`, min/max bounds, ~5–10s cooldowns. Spec impact: keep default.
- R5 — Slots: ⚠️ paytable not published. Kept our weighted 8-symbol reels and payout table
  (RTP target 92–96%, verified by our own Monte-Carlo test). Spec impact: keep default.
- R6 — Blackjack: ⚠️ not verifiable live. Kept: dealer stands soft-17, natural pays 3:2, double-down
  on first action only, no split/insurance, 60s timeout auto-stand, button interaction.
  Spec impact: keep default.
- R7 — Economy: ⚠️ not verifiable live. Kept daily + streak, give with tax sink, chat drops
  (first-click-wins), leaderboard. Spec impact: keep default.
- R8 — Excluded systems: ✅ confirmed conceptually — OwO's public marketing describes pets,
  hunting, shop, battle, weapons, lootboxes, quests, pray/curse, cookies, marriage, zoo, teams.
  These are deliberately EXCLUDED here and enforced by the scope-gate test. Spec impact: keep.

### BOLTBOT
- R9 — Two trigger modes: ⚠️ partial. https://boltbot.app reachable (200); marketing confirms an
  AI Discord chatbot with mention + channel usage. We implement mention-anywhere + dedicated AI
  channel + reply-to-self affordance. Spec impact: keep default.
- R10 — Conversation handling: ⚠️ not verifiable live. Kept per-user-per-channel memory, TTL,
  reset command, admin persona, Discord reply reference, typing indicator, friendly rate-limit copy.

### DISCORD PLATFORM
- R11 — Components V2: ✅ verified against
  https://discord.com/developers/docs/components/reference and
  https://discord.com/developers/docs/components/overview
  - Message flag `IsComponentsV2` = **32768** (`1 << 15`). Example payloads in docs use `"flags": 32768`.
  - **40 total components** per message ("Messages allow up to 40 total components").
  - **Total text across all TextDisplay components ≤ 4000 characters** (not per component).
  - **MediaGallery 1–10 items**; each item description ≤ 1024 chars.
  - Section = text + exactly one accessory (button OR thumbnail) — enforced by builder API.
  - `content`, `embeds`, `poll`, `stickers` are disabled/forbidden with CV2.
  - Spec impact: **adjust** splitter to 3800 total; keep 40-component guard.
- R12 — Application emojis: ✅ verified against
  https://discord.com/developers/docs/resources/emoji
  - Endpoints exist: `GET/POST /applications/{application.id}/emojis`,
    `GET/PATCH/DELETE /applications/{application.id}/emojis/{emoji.id}`.
  - List returns `{ items: [...] }`.
  - **Max file size 256 KiB** for emojis (static & animated). Over-size → 400.
  - Create body: `{ name, image }` where image is a data URI.
  - Spec impact: keep default (≤ 40 static, validate PNG magic + ≤ 256 KiB).
- R13 — Privileged intents: ✅ page reachable (https://discord.com/developers/docs/topics/gateway).
  `MessageContent` and `GuildMembers` are privileged and must be enabled in the Developer Portal.
  Intents used: Guilds, GuildMessages, MessageContent, GuildMembers. Spec impact: keep default.
- R14 — discord.js: ✅ `npm view discord.js version` → **14.28.1** (≥ 14.19 minimum). Builders
  (Container/TextDisplay/Section/Separator/MediaGallery/File/Thumbnail) are exported from the
  package root (confirmed in installed `node_modules` types). Spec impact: keep default.

### GEMINI
- R15 — Models/pricing: ✅ page reachable (https://ai.google.dev/gemini-api/docs/pricing). Model
  ids present include `gemini-2.5-flash` and `gemini-2.5-flash-lite`. Pricing tables are live and
  change; we do not hardcode prices. Default model stays `gemini-2.5-flash` (env-overridable).
  Spec impact: keep default.
- R16 — @google/genai SDK: ✅ `npm view @google/genai version` → **3.9.0**. API surface confirmed
  after install: `new GoogleGenAI({ apiKey })`, `client.models.generateContent({ model, contents,
  config })`, `response.text`, `response.usageMetadata.promptTokenCount/candidatesTokenCount/
  totalTokenCount`. Spec impact: keep default (verify again in code against installed types).

### EMOJI SOURCES
- R17 — Sources: ✅ primary Twemoji (jdecked fork) via jsDelivr —
  `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/{codepoint}.png`.
  Verified HTTP 200 for `1fa99`, `37-20e3`, `2660`, `1f0cf`. ❌ Noto PNG mirror 404.
  ✅ OpenMoji fallback 200: `https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/618x618/{UPPER}.png`.
  Missing glyph handling: try Twemoji → OpenMoji → unicode fallback (never crash).
  Spec impact: **adjust** fallback order (OpenMoji replaces Noto).
- R18 — Licensing: ✅ Twemoji artwork **CC-BY 4.0** (code MIT); OpenMoji **CC-BY-SA 4.0**.
  Attribution shipped in `assets/emojis/ATTRIBUTION.md` (source, license, links). Spec impact: keep.

## Gate
RESEARCH.md committed before any feature code (see git history). Spec defaults retained except the
two adaptations above (splitter budget, emoji fallback order).
