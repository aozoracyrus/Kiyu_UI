interface MongoError {
  code?: number;
}

/** Mongo raises 11000 when two concurrent upserts race to insert the same unique key. */
export function isDuplicateKey(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as MongoError).code === 11000;
}
