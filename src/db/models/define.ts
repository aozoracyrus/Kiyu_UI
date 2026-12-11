import mongoose, { type Model, type Schema } from 'mongoose';

/**
 * Reuse an already-compiled model so re-importing a module (tests, hot reload)
 * never throws `OverwriteModelError`.
 */
export function defineModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}
