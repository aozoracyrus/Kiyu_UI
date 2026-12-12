import { EmojiAssetModel } from '../models/index.js';
import { EmojiNames } from '../../ui/theme.js';
export async function upsertEmoji(asset) {
    await EmojiAssetModel.updateOne({
        name: asset.name
    }, {
        $set: asset
    }, {
        upsert: true
    }).exec();
}
export async function removeEmoji(name) {
    await EmojiAssetModel.deleteOne({
        name
    }).exec();
}
export async function allEmojis() {
    return EmojiAssetModel.find({}).lean().exec();
}
/** Names that are missing from Discord or still carry older artwork. */ export async function staleArtNames(version) {
    const rows = await EmojiAssetModel.find({}).select('name artVersion').lean().exec();
    const current = new Set(rows.filter((row)=>row.artVersion === version).map((row)=>row.name));
    return EmojiNames.filter((name)=>!current.has(name));
}
export async function loadEmojiMap() {
    const assets = await allEmojis();
    const map = {};
    for (const a of assets)map[a.name] = {
        id: a.emojiId,
        animated: a.animated
    };
    return map;
}
