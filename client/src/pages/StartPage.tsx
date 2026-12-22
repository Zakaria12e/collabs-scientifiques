import { Navigate } from 'react-router';
import { START_RESEARCHER } from './start';

/** L'application s'ouvre directement sur un chercheur, annoncé comme un cas réussi. */
export function StartPage() {
  return <Navigate replace to={`/chercheur/${START_RESEARCHER}`} state={{ source: 'success' }} />;
}
