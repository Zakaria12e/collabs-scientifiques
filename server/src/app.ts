import { join } from 'node:path';
import express, { type Express } from 'express';
import type { CollaborationHistory } from './graph/history.ts';
import { handleError, unknownRoute } from './routes/errors.ts';
import { evaluationRoutes } from './routes/evaluation.ts';
import { networkRoutes } from './routes/network.ts';
import { researcherRoutes } from './routes/researchers.ts';
import { trialRoutes } from './routes/trials.ts';
import type { Storage } from './storage/index.ts';

/**
 * L'API complète, et l'interface si `clientFolder` est donné. Cette fonction ne
 * démarre pas le serveur, ce qui permet de la tester.
 */
export function createApp(
  history: CollaborationHistory,
  storage: Storage,
  clientFolder?: string,
): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  app.use('/api/network', networkRoutes(history));
  app.use('/api/researchers', researcherRoutes(history, storage));
  app.use('/api/evaluation', evaluationRoutes(storage));
  app.use('/api/trials', trialRoutes(history, storage));
  app.use('/api', unknownRoute);
  if (clientFolder) {
    app.use(express.static(clientFolder));
    // Les autres adresses sont des écrans : c'est l'interface qui les interprète.
    app.get('/{*path}', (_request, response) => response.sendFile(join(clientFolder, 'index.html')));
  }
  app.use(unknownRoute);
  app.use(handleError);
  return app;
}
