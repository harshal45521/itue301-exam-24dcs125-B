import mongoose from 'mongoose';

export async function connectDB(uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medislot') {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  await mongoose.connect(uri);
  return mongoose.connection;
}
