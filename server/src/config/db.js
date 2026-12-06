import mongoose from 'mongoose';

/**
 * Connect to MongoDB using Mongoose with explicit connection guards.
 * @param {string} mongoUri
 */
export async function connectDB(mongoUri) {
  if (!mongoUri) {
    throw new Error('Cannot connect to MongoDB: MONGO_URI is empty.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri);
  return mongoose.connection;
}

/**
 * Gracefully close the active Mongoose connection.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
