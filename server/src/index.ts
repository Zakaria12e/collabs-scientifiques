import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { loadEnvironment } from './environment.ts';
import { loadHistory } from './graph/history.ts';
import { openStorage } from './storage/index.ts';
import { warmUp } from './warmUp.ts';

loadEnvironment();
const port = Number(process.env.PORT ?? 3000);

const storage = await openStorage();
const history = loadHistory();
if (!(await warmUp(history, storage))) {
  console.warn('Les résultats ne sont pas encore calculés. Lancez : npm run precompute');
}

/** L'interface construite par `npm run build`. En développement, Vite la sert à part. */
const clientFolder = fileURLToPath(new URL('../../client/dist', import.meta.url));
const hasClient = existsSync(clientFolder);

const server = createApp(history, storage, hasClient ? clientFolder : undefined).listen(port, (error) => {
  if (error) {
    const busy = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
    console.error(busy ? `Le port ${port} est déjà utilisé. Changez PORT dans le fichier .env.` : error);
    process.exit(1);
  }
  const place = storage.kind === 'mongodb' ? 'MongoDB' : 'fichiers JSON';
  console.log(`Serveur prêt : http://localhost:${port} (stockage : ${place})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => void storage.close().then(() => process.exit(0)));
  });
}
