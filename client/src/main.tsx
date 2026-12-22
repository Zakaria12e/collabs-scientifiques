import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ApiError } from './api/client';
import './index.css';
import { ResearcherPage } from './pages/ResearcherPage';
import { ResultsPage } from './pages/ResultsPage';
import { StartPage } from './pages/StartPage';

/** Chargée à part : les formules pèsent lourd et ne servent que là. */
const MethodsPage = lazy(() => import('./pages/MethodsPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Le passé ne change pas : une réponse déjà reçue reste valable.
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      // Au démarrage, l'interface est prête avant le serveur : on lui laisse 15 secondes.
      retry: (failures, error) => error instanceof ApiError && error.code === 'offline' && failures < 15,
      retryDelay: 1_000,
    },
  },
});

const router = createBrowserRouter([
  { path: '/', element: <StartPage /> },
  { path: '/chercheur', element: <StartPage /> },
  { path: '/chercheur/:id', element: <ResearcherPage /> },
  {
    path: '/methodes',
    element: (
      <Suspense>
        <MethodsPage />
      </Suspense>
    ),
  },
  { path: '/resultats', element: <ResultsPage /> },
  { path: '*', element: <Navigate replace to="/" /> },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
