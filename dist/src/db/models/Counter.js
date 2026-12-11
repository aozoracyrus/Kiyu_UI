import { Schema } from 'mongoose';
import { defineModel } from './define.js';
const CounterSchema = new Schema({
    guildId: {
        type: String,
        required: true
    },
    name: {
        type: String,
        required: true
    },
    seq: {
        type: Number,
        default: 0
    }
});
CounterSchema.index({
    guildId: 1,
    name: 1
}, {
    unique: true
});
export const CounterModel = defineModel('Counter', CounterSchema);
