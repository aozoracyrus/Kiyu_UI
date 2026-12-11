import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const PendingBetSchema = new Schema({
    guildId: {
        type: String,
        required: true
    },
    userId: {
        type: String,
        required: true
    },
    game: {
        type: String,
        enum: [
            'coinflip',
            'slots',
            'blackjack'
        ],
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    timestamps: {
        createdAt: true,
        updatedAt: false
    }
});
PendingBetSchema.index({
    guildId: 1,
    userId: 1,
    game: 1
});
export const PendingBetModel = defineModel('PendingBet', PendingBetSchema);
