const startedAt = Date.now();
function utcDay(now = new Date()) {
    return now.toISOString().slice(0, 10);
}
const counters = {
    day: utcDay(),
    commands: 0,
    aiReplies: 0
};
function roll() {
    const today = utcDay();
    if (counters.day !== today) {
        counters.day = today;
        counters.commands = 0;
        counters.aiReplies = 0;
    }
}
export function recordCommand() {
    roll();
    counters.commands += 1;
}
export function recordAiReply() {
    roll();
    counters.aiReplies += 1;
}
export function metricsSnapshot() {
    roll();
    return {
        day: counters.day,
        commands: counters.commands,
        aiReplies: counters.aiReplies,
        startedAt
    };
}
