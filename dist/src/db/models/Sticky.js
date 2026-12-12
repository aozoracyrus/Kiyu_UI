import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const StickySchema = new Schema({
    guildId: {
        type: String,
        required: true
    },
    channelId: {
        type: String,
        required: true
    },
    content: {
        type: String,
        required: true
    },
    messageId: {
        type: String,
        default: null
    }
});
StickySchema.index({
    guildId: 1,
    channelId: 1
}, {
    unique: true
});
export const StickyModel = defineModel('Sticky', StickySchema);
