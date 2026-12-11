import mongoose from 'mongoose';
/**
 * Reuse an already-compiled model so re-importing a module (tests, hot reload)
 * never throws `OverwriteModelError`.
 */ export function defineModel(name, schema) {
    return mongoose.models[name] ?? mongoose.model(name, schema);
}
