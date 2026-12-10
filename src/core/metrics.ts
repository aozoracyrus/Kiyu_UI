interface DayCounters {
  day: string;
  commands: number;
  aiReplies: number;
}

const startedAt = Date.now();

function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const counters: DayCounters = { day: utcDay(), commands: 0, aiReplies: 0 };

function roll(): void {
  const today = utcDay();
  if (counters.day !== today) {
    counters.day = today;
    counters.commands = 0;
    counters.aiReplies = 0;
  }
}

export function recordCommand(): void {
  roll();
  counters.commands += 1;
}

export function recordAiReply(): void {
  roll();
  counters.aiReplies += 1;
}

export interface MetricsSnapshot {
  day: string;
  commands: number;
  aiReplies: number;
  startedAt: number;
}

export function metricsSnapshot(): MetricsSnapshot {
  roll();
  return { day: counters.day, commands: counters.commands, aiReplies: counters.aiReplies, startedAt };
}
