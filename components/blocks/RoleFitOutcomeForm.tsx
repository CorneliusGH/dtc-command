'use client';

import { useActionState } from 'react';
import { recordRoleFitOutcome, type OutcomeState } from '@/app/(portal)/org/actions';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { TextArea } from '@/components/ui/TextArea';

const initialState: OutcomeState = {};

type Props = {
  proposalId: string;
  person: string;
  /** The options from config/talent.json, in config order. None is checked and none is marked. */
  outcomes: Array<{ value: string; label: string }>;
};

/** A leader records the outcome of a role-fit review: one option and a note, both chosen by them. */
export function RoleFitOutcomeForm({ proposalId, person, outcomes }: Props) {
  const [state, formAction, pending] = useActionState(recordRoleFitOutcome, initialState);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="proposalId" value={proposalId} />
      <RadioGroup name="outcome" legend={`Outcome for ${person}`} options={outcomes} required disabled={pending} />
      <TextArea id={`note-${proposalId}`} name="note" label="Note (required)" required maxLength={2000} disabled={pending} />
      <p role="alert" aria-live="polite" className="min-h-5 text-sm text-bad">
        {state.error ?? ''}
      </p>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? 'Recording' : 'Record outcome'}
      </Button>
    </form>
  );
}
