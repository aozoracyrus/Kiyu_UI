import mongoose, { Schema } from 'mongoose';
const EmojiAssetSchema = new Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    emojiId: {
        type: String,
        required: true
    },
    animated: {
        type: Boolean,
        default: false
    },
    source: {
        type: String,
        default: ''
    },
    sha256: {
        type: String,
        default: ''
    },
    uploadedAt: {
        type: Date,
        default: ()=>new Date()
    }
});
export const EmojiAssetModel = mongoose.model('EmojiAsset', EmojiAssetSchema);
