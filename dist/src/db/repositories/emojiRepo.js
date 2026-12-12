import { EmojiAssetModel } from '../models/index.js';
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
export async function staleArtNames(version) {
    const rows = await EmojiAssetModel.find({
        artVersion: {
            $ne: version
        }
    }).select('name').lean().exec();
    return rows.map((row)=>row.name);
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
