import type { ErrorRequestHandler, RequestHandler } from 'express';

/** Une erreur à montrer telle quelle : elle dit ce qui s'est passé et quoi faire. */
export class ApiError extends Error {
  readonly status: number;
  /** Code court, pour que l'interface reconnaisse le cas. */
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const unknownRoute: RequestHandler = (request) => {
  throw new ApiError(404, 'unknown_route', `La route ${request.method} ${request.originalUrl.split('?')[0]} n'existe pas.`);
};

export const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof ApiError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    const message = "Le contenu envoyé n'est pas un JSON valide.";
    response.status(400).json({ error: { code: 'invalid_body', message } });
    return;
  }
  console.error(error);
  const message = 'Une erreur inattendue est survenue. Le détail est dans le terminal du serveur.';
  response.status(500).json({ error: { code: 'internal', message } });
};
