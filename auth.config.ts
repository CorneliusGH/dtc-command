// Edge-safe half of the Auth.js setup: no Prisma, no bcrypt, no Node-only imports.
// proxy.ts builds its session check from this; auth.ts adds the Credentials provider.
import type { NextAuthConfig } from 'next-auth';

export const SIGN_IN_PATH = '/signin';

export const authConfig = {
  pages: { signIn: SIGN_IN_PATH },
  session: { strategy: 'jwt' },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
