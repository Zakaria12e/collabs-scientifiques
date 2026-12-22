import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';

const links = [
  { to: '/chercheur', name: 'Chercheur' },
  { to: '/methodes', name: 'Méthodes' },
  { to: '/resultats', name: 'Résultats' },
];

export function Navigation() {
  return (
    <nav className="pointer-events-auto flex gap-6 self-start">
      {links.map(({ to, name }) => (
        <NavLink key={to} to={to} className={({ isActive }) => cn('hover:text-ink', isActive ? 'text-ink' : 'text-muted')}>
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
