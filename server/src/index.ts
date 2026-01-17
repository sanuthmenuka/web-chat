import { config } from './config';
import { createApp } from './app';

async function main(): Promise<void> {
  const { httpServer, io, mongo } = await createApp();

  httpServer.listen(config.port, config.host, () => {
    console.log(`[server] listening on http://${config.host}:${config.port}`);
  });

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    console.log(`[server] ${signal} received. Shutting down...`);

    await new Promise<void>((resolve, reject) => {
      io.close((ioError) => {
        if (ioError) {
          reject(ioError);
          return;
        }

        httpServer.close((serverError) => {
          if (serverError) {
            reject(serverError);
            return;
          }
          resolve();
        });
      });
    });

    await mongo.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT').catch((error) => {
      console.error('[server] shutdown failed', error);
      process.exit(1);
    });
  });

  process.on('SIGTERM', () => {
    shutdown('SIGTERM').catch((error) => {
      console.error('[server] shutdown failed', error);
      process.exit(1);
    });
  });
}

main().catch((error) => {
  console.error('[server] startup failed', error);
  process.exit(1);
});
