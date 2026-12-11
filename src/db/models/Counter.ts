import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface CounterShape {
  guildId: string;
  name: string;
  seq: number;
}

const CounterSchema = new Schema({
  guildId: { type: String, required: true },
  name: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

CounterSchema.index({ guildId: 1, name: 1 }, { unique: true });

export const CounterModel = defineModel<CounterShape>('Counter', CounterSchema);
