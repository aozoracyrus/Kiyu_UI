import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export type GiveawayStatus = 'active' | 'ended';

export interface GiveawayShape {
  giveawayId: string;
  guildId: string;
  channelId: string;
  messageId: string | null;
  hostId: string;
  prize: string;
  winnerCount: number;
  entries: string[];
  winnerIds: string[];
  endsAt: Date;
  endedAt: Date | null;
  status: GiveawayStatus;
}

const GiveawaySchema = new Schema<GiveawayShape>(
  {
    giveawayId: { type: String, required: true, unique: true },
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    messageId: { type: String, default: null },
    hostId: { type: String, required: true },
    prize: { type: String, required: true, maxlength: 200 },
    winnerCount: { type: Number, required: true, min: 1, max: 20 },
    entries: { type: [String], default: [] },
    winnerIds: { type: [String], default: [] },
    endsAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    status: { type: String, enum: ['active', 'ended'], default: 'active' },
  },
  { timestamps: true },
);

GiveawaySchema.index({ guildId: 1, status: 1, endsAt: 1 });
GiveawaySchema.index({ status: 1, endsAt: 1 });

export const GiveawayModel = defineModel<GiveawayShape>('Giveaway', GiveawaySchema);
