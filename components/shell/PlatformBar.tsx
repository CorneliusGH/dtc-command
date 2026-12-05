import { resetDemoAction, signOutAction, switchPersona } from '@/app/actions';
import { BarFrame } from '@/components/shell/BarFrame';
import { PersonaSwitcher } from '@/components/shell/PersonaSwitcher';
import { UserMenu } from '@/components/shell/UserMenu';
import { portal } from '@/lib/config';
import { isAdmin } from '@/lib/data/users';
import { getPersona } from '@/lib/persona';

type PlatformBarProps = { user: { name: string; email: string } };

export async function PlatformBar({ user }: PlatformBarProps) {
  const [persona, admin] = await Promise.all([getPersona(), isAdmin(user.email).catch(() => false)]);
  return (
    <BarFrame>
      <PersonaSwitcher
        personas={portal.personas.map((p) => ({ id: p.id, name: p.name, label: p.label }))}
        current={persona.id}
        onSwitch={switchPersona}
      />
      <UserMenu
        name={user.name}
        email={user.email}
        items={portal.userMenu}
        onSignOut={signOutAction}
        onReset={admin ? resetDemoAction : undefined}
      />
    </BarFrame>
  );
}
