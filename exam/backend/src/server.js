import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { seedIfEmpty } from './seed.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDB(process.env.MONGO_URI);
    console.log('Connected to MongoDB');
    await seedIfEmpty();

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`MediSlot API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
