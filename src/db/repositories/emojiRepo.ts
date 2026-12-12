import { EmojiAssetModel, type EmojiAssetShape } from '../models/index.js';
import type { EmojiEntry } from '../../ui/emoji.js';

export async function upsertEmoji(asset: EmojiAssetShape): Promise<void> {
  await EmojiAssetModel.updateOne(
    { name: asset.name },
    { $set: asset },
    { upsert: true },
  ).exec();
}

export async function removeEmoji(name: string): Promise<void> {
  await EmojiAssetModel.deleteOne({ name }).exec();
}

export async function allEmojis(): Promise<EmojiAssetShape[]> {
  return EmojiAssetModel.find({}).lean<EmojiAssetShape[]>().exec();
}

export async function staleArtNames(version: number): Promise<string[]> {
  const rows = await EmojiAssetModel.find({ artVersion: { $ne: version } })
    .select('name')
    .lean<{ name: string }[]>()
    .exec();
  return rows.map((row) => row.name);
}

export async function loadEmojiMap(): Promise<Record<string, EmojiEntry>> {
  const assets = await allEmojis();
  const map: Record<string, EmojiEntry> = {};
  for (const a of assets) map[a.name] = { id: a.emojiId, animated: a.animated };
  return map;
}
