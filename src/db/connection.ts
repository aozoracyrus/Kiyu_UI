import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../core/logger.js';

export async function connectDb(uri: string = env.MONGODB_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  logger.info({ db: mongoose.connection.name }, 'mongo connected');
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  logger.info('mongo disconnected');
}

export function dbReady(): boolean {
  return mongoose.connection.readyState === 1;
}
