// Chemin : server.js
// Point d'entrée : vérifie la configuration, connecte la base, prépare les
// données initiales puis démarre l'API BALOR WAX.
import 'dotenv/config';
import { env } from './src/config/env.js';
import { connectDatabase, disconnectDatabase } from './src/config/db.js';
import { createApp } from './src/app.js';
import { bootstrap } from './src/seed/bootstrap.js';

async function start() {
  await connectDatabase();
  await bootstrap();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[BALOR WAX] API démarrée sur le port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[BALOR WAX] Arrêt demandé (${signal})`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => {
  console.error('[BALOR WAX] Promesse rejetée non gérée :', err);
});

start().catch((err) => {
  console.error('[BALOR WAX] Échec du démarrage :', err.message);
  process.exit(1);
});
