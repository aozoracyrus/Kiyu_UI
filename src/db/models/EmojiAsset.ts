import { Schema } from 'mongoose';
import { defineModel } from './define.js';

export interface EmojiAssetShape {
  name: string;
  emojiId: string;
  animated: boolean;
  source: string;
  sha256: string;
  artVersion: number;
  uploadedAt: Date;
}

const EmojiAssetSchema = new Schema({
  name: { type: String, required: true, unique: true, index: true },
  emojiId: { type: String, required: true },
  animated: { type: Boolean, default: false },
  source: { type: String, default: '' },
  sha256: { type: String, default: '' },
  artVersion: { type: Number, default: 0 },
  uploadedAt: { type: Date, default: () => new Date() },
});

export const EmojiAssetModel = defineModel<EmojiAssetShape>('EmojiAsset', EmojiAssetSchema);
