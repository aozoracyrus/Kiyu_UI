/** Mongo raises 11000 when two concurrent upserts race to insert the same unique key. */ export function isDuplicateKey(err) {
    return typeof err === 'object' && err !== null && err.code === 11000;
}
