import { CounterModel, ModCaseModel, type ModCaseShape, type ModCaseType } from '../models/index.js';

export async function nextCaseId(guildId: string): Promise<number> {
  const doc = await CounterModel.findOneAndUpdate(
    { guildId, name: 'modcase' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).exec();
  return doc?.seq ?? 1;
}

export interface CreateCaseInput {
  guildId: string;
  type: ModCaseType;
  targetId: string | null;
  moderatorId: string;
  reason: string;
  durationMs?: number | null;
  extra?: Record<string, unknown>;
}

export async function createCase(input: CreateCaseInput): Promise<ModCaseShape> {
  const caseId = await nextCaseId(input.guildId);
  const doc = await ModCaseModel.create({
    guildId: input.guildId,
    caseId,
    type: input.type,
    targetId: input.targetId,
    moderatorId: input.moderatorId,
    reason: input.reason,
    durationMs: input.durationMs ?? null,
    extra: input.extra ?? {},
  });
  return doc.toObject() as ModCaseShape;
}

export async function getCase(guildId: string, caseId: number): Promise<ModCaseShape | null> {
  return ModCaseModel.findOne({ guildId, caseId }).lean<ModCaseShape>().exec();
}

export async function listWarns(
  guildId: string,
  targetId: string,
  page: number,
  pageSize = 8,
): Promise<{ rows: ModCaseShape[]; total: number }> {
  const filter = { guildId, targetId, type: 'warn' as const };
  const total = await ModCaseModel.countDocuments(filter).exec();
  const rows = await ModCaseModel.find(filter)
    .sort({ caseId: -1 })
    .skip(Math.max(0, page - 1) * pageSize)
    .limit(pageSize)
    .lean<ModCaseShape[]>()
    .exec();
  return { rows, total };
}

export async function deleteCase(guildId: string, caseId: number): Promise<boolean> {
  const res = await ModCaseModel.deleteOne({ guildId, caseId }).exec();
  return (res.deletedCount ?? 0) > 0;
}

export async function setXpAdjustCase(
  guildId: string,
  targetId: string,
  moderatorId: string,
  delta: number,
): Promise<ModCaseShape> {
  return createCase({
    guildId,
    type: 'xp-adjust',
    targetId,
    moderatorId,
    reason: 'xp adjustment',
    extra: { delta },
  });
}
