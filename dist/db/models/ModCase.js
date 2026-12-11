import mongoose, { Schema } from 'mongoose';
const ModCaseSchema = new Schema({
    guildId: {
        type: String,
        required: true
    },
    caseId: {
        type: Number,
        required: true
    },
    type: {
        type: String,
        required: true
    },
    targetId: {
        type: String,
        default: null
    },
    moderatorId: {
        type: String,
        required: true
    },
    reason: {
        type: String,
        default: ''
    },
    durationMs: {
        type: Number,
        default: null
    },
    extra: {
        type: Schema.Types.Mixed,
        default: {}
    }
}, {
    timestamps: {
        createdAt: true,
        updatedAt: false
    }
});
ModCaseSchema.index({
    guildId: 1,
    caseId: 1
}, {
    unique: true
});
ModCaseSchema.index({
    guildId: 1,
    targetId: 1,
    createdAt: -1
});
export const ModCaseModel = mongoose.model('ModCase', ModCaseSchema);
