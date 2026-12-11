import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface ConversationTurn {
  role: 'user' | 'model';
  text: string;
  at: Date;
}

export interface AiConversationShape {
  guildId: string;
  channelId: string;
  userId: string;
  turns: ConversationTurn[];
  expiresAt: Date;
}

const TurnSchema = new Schema(
  {
    role: { type: String, enum: ['user', 'model'], required: true },
    text: { type: String, required: true },
    at: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const AiConversationSchema = new Schema({
  guildId: { type: String, required: true },
  channelId: { type: String, required: true },
  userId: { type: String, required: true },
  turns: { type: [TurnSchema], default: [] },
  expiresAt: { type: Date, required: true },
});

AiConversationSchema.index({ guildId: 1, channelId: 1, userId: 1 }, { unique: true });
AiConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AiConversationModel = defineModel<AiConversationShape>('AiConversation', AiConversationSchema);
