import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { pickResearcher } from '@/api/client';
import { DEFAULT_METHOD } from '@/api/methods';
import { LAST_YEAR } from '@/researcher/Timeline';

/** L'application s'ouvre directement sur un chercheur tiré au hasard. */
export function StartPage() {
  const { data, error } = useQuery({
    queryKey: ['start'],
    queryFn: () => pickResearcher('random', { year: LAST_YEAR, method: DEFAULT_METHOD }),
    gcTime: 0,
  });
  if (error) return <p className="p-8">{error.message}</p>;
  if (!data) return null;
  return <Navigate replace to={`/chercheur/${data.id}`} state={{ source: data.mode }} />;
}
