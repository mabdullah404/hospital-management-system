import { getEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

async function startServer() {
  const env = getEnv();
  await connectDB(env.mongoUri);

  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`MediCare HMS API listening on port ${env.port} (${env.nodeEnv})`);
  });

  async function shutdown(signal) {
    console.log(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start MediCare HMS server:', err.message);
  process.exit(1);
});
