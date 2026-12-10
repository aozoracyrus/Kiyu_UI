const MD_CHARS = /([\\*_~`|>[\]()#])/g;

/** Escape markdown and neutralize mentions in user-provided text echoed into cards. */
export function sanitizeUserText(input: string, max = 1000): string {
  let s = input.slice(0, max);
  s = s.replace(/@(everyone|here)/gi, '@\u200b$1');
  s = s.replace(/<@[!&]?\d+>/g, '[mention]');
  s = s.replace(MD_CHARS, '\\$1');
  return s;
}

/** Neutralize mass mentions in model output while leaving normal markdown intact. */
export function stripMassMentions(input: string): string {
  return input
    .replace(/@(everyone|here)/gi, '@\u200b$1')
    .replace(/<@&\d+>/g, '');
}

/** Remove the bot's own mentions from a prompt. */
export function stripBotMentions(content: string, botId: string): string {
  const pattern = new RegExp(`<@!?${botId}>`, 'g');
  return content.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
}

/** Truncate with an ellipsis marker. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}…`;
}
