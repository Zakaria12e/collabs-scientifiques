import { Navigate } from 'react-router';
import { LAST_YEAR } from '@/researcher/timelineScale';
import type { Choice } from './ResearcherPage';
import { START_RESEARCHER } from './start';

/** L'application s'ouvre directement sur un chercheur, annoncé comme un cas réussi. */
export function StartPage() {
  const choice: Choice = { source: 'success', year: LAST_YEAR };
  return <Navigate replace to={`/chercheur/${START_RESEARCHER}`} state={{ choice }} />;
}
