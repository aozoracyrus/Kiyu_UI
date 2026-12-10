import { describe, expect, it } from 'vitest';
import { metricsSnapshot, recordAiReply, recordCommand } from '../../src/core/metrics.js';

describe('metrics counters', () => {
  it('counts commands and AI replies', () => {
    const before = metricsSnapshot();
    recordCommand();
    recordAiReply();
    const after = metricsSnapshot();
    expect(after.commands).toBe(before.commands + 1);
    expect(after.aiReplies).toBe(before.aiReplies + 1);
  });

  it('reports a UTC day and a boot timestamp', () => {
    const snapshot = metricsSnapshot();
    expect(snapshot.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(snapshot.startedAt).toBeLessThanOrEqual(Date.now());
  });
});
