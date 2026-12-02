import mongoose from 'mongoose';

let connecting: Promise<typeof mongoose> | null = null;

export function connectDb(uri: string) {
  mongoose.set('strictQuery', true);
  connecting ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 10 });
  return connecting;
}

export async function disconnectDb() {
  connecting = null;
  await mongoose.disconnect();
}

export async function pingDb(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const res = await db.admin().ping();
    return res.ok === 1;
  } catch {
    return false;
  }
}
