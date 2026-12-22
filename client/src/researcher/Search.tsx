import { useState, type FormEvent } from 'react';
import type { TrialSource } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface SearchProps {
  isPicking: boolean;
  onSearch: (id: string) => void;
  onPick: (mode: TrialSource) => void;
}

export function Search({ isPicking, onSearch, onPick }: SearchProps) {
  const [value, setValue] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim() === '') return;
    onSearch(value.trim());
    setValue('');
  };

  return (
    <div className="space-y-2">
      <form className="flex gap-2" onSubmit={submit}>
        <Input
          aria-label="Numéro de chercheur"
          placeholder="Numéro de chercheur"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button type="submit">Voir</Button>
      </form>
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={isPicking} onClick={() => onPick('random')}>
          Au hasard
        </Button>
        <Button disabled={isPicking} onClick={() => onPick('success')}>
          Un cas réussi
        </Button>
      </div>
    </div>
  );
}
