import { CounterModel, ModCaseModel } from '../models/index.js';
export async function nextCaseId(guildId) {
    const doc = await CounterModel.findOneAndUpdate({
        guildId,
        name: 'modcase'
    }, {
        $inc: {
            seq: 1
        }
    }, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
    }).exec();
    return doc?.seq ?? 1;
}
export async function createCase(input) {
    const caseId = await nextCaseId(input.guildId);
    const doc = await ModCaseModel.create({
        guildId: input.guildId,
        caseId,
        type: input.type,
        targetId: input.targetId,
        moderatorId: input.moderatorId,
        reason: input.reason,
        durationMs: input.durationMs ?? null,
        extra: input.extra ?? {}
    });
    return doc.toObject();
}
export async function getCase(guildId, caseId) {
    return ModCaseModel.findOne({
        guildId,
        caseId
    }).lean().exec();
}
export async function listWarns(guildId, targetId, page, pageSize = 8) {
    const filter = {
        guildId,
        targetId,
        type: 'warn'
    };
    const total = await ModCaseModel.countDocuments(filter).exec();
    const rows = await ModCaseModel.find(filter).sort({
        caseId: -1
    }).skip(Math.max(0, page - 1) * pageSize).limit(pageSize).lean().exec();
    return {
        rows,
        total
    };
}
export async function deleteCase(guildId, caseId) {
    const res = await ModCaseModel.deleteOne({
        guildId,
        caseId
    }).exec();
    return (res.deletedCount ?? 0) > 0;
}
export async function setXpAdjustCase(guildId, targetId, moderatorId, delta) {
    return createCase({
        guildId,
        type: 'xp-adjust',
        targetId,
        moderatorId,
        reason: 'xp adjustment',
        extra: {
            delta
        }
    });
}
