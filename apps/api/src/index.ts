import { app } from './app';
import { prisma } from './db/prisma';
import { logger } from './services/logger';

const port = Number(process.env.PORT ?? 4000);

const server = app.listen(port, () => {
  logger.info('API server listening', { port });
});

async function shutdown(signal: string): Promise<void> {
  logger.info('Shutting down API server', { signal });
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
