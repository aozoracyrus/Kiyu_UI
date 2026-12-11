import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const AiUsageDailySchema = new Schema({
    dateKey: {
        type: String,
        required: true
    },
    scope: {
        type: String,
        enum: [
            'user',
            'guild',
            'global'
        ],
        required: true
    },
    guildId: {
        type: String,
        required: true
    },
    userId: {
        type: String,
        required: true
    },
    requests: {
        type: Number,
        default: 0
    },
    inputTokens: {
        type: Number,
        default: 0
    },
    outputTokens: {
        type: Number,
        default: 0
    },
    alert80Sent: {
        type: Boolean,
        default: false
    }
});
AiUsageDailySchema.index({
    dateKey: 1,
    scope: 1,
    guildId: 1,
    userId: 1
}, {
    unique: true
});
export const AiUsageDailyModel = defineModel('AiUsageDaily', AiUsageDailySchema);
