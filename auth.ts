// Auth.js v5: Credentials sign-in against the seeded User table, JWT sessions.
import bcrypt from 'bcryptjs';
import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { z } from 'zod';
import { authConfig } from '@/auth.config';
import { writeAudit } from '@/lib/data/audit';
import { countUsers, findUserByEmail } from '@/lib/data/users';

/** The database has no sign-in user: the seed has not been run. */
export class NoUsersError extends CredentialsSignin {
  code = 'no_users';
}

/** The database could not be reached or has no tables yet. */
export class DatabaseUnavailableError extends CredentialsSignin {
  code = 'database_unavailable';
}

const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        let user;
        try {
          user = await findUserByEmail(parsed.data.email);
          if (!user && (await countUsers()) === 0) throw new NoUsersError();
        } catch (error) {
          if (error instanceof NoUsersError) throw error;
          throw new DatabaseUnavailableError();
        }
        if (!user) return null;

        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
  events: {
    async signIn({ user }) {
      await writeAudit({
        actor: user.email ?? 'unknown',
        action: 'sign_in',
        entity: 'user',
        entityId: user.id ?? 'unknown',
      });
    },
  },
});
