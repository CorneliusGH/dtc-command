'use server';

import { AuthError } from 'next-auth';
import { signIn } from '@/auth';

export type SignInState = { error?: string };

/** Only same-site paths are accepted as a return address. */
function safePath(value: FormDataEntryValue | null): string {
  const path = typeof value === 'string' ? value : '';
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') ? path : '/';
}

export async function authenticate(_prev: SignInState, formData: FormData): Promise<SignInState> {
  try {
    await signIn('credentials', {
      email: formData.get('email'),
      password: formData.get('password'),
      redirectTo: safePath(formData.get('callbackUrl')),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as AuthError & { code?: string }).code;
      if (code === 'no_users') return { error: 'No sign-in user yet: run npm run seed.' };
      if (code === 'database_unavailable') {
        return { error: 'The database is not reachable: check .env.local and run npm run db:deploy.' };
      }
      return { error: 'Email or password not recognized.' };
    }
    throw error; // the redirect after a successful sign-in travels as a thrown value
  }
  return {};
}
