'use client';

import { useActionState } from 'react';
import { authenticate, type SignInState } from '@/app/signin/actions';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';

const initialState: SignInState = {};

export function SignInForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, pending] = useActionState(authenticate, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <TextField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="username"
        required
        autoFocus
      />
      <TextField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        required
      />
      <p role="alert" aria-live="polite" className="min-h-5 text-sm text-bad">
        {state.error ?? ''}
      </p>
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? 'Signing in' : 'Sign in'}
      </Button>
    </form>
  );
}
