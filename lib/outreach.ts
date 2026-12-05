// Outreach drafts (PRD 5.5, 7): written by code from an owner's record and labelled with the
// outreach agent's name. A draft is a proposal: the advisor edits it and approves it, and
// approving logs it. Nothing here, or anywhere in the app, sends a message.
import { formatDate } from '@/lib/dates';

export type OutreachReason = 'door_exit' | 'waitlist' | 'service_due' | 'dormant' | 'follow_up';
export type DraftChannel = 'text' | 'email';

export type DraftSubject = {
  firstName: string;
  advisorName: string;
  /** The owner's most recent watch, by name. */
  watchName: string;
  channelPref: string;
  /** Set when the owner bought at a door that is on notice and has never been contacted. */
  exitingDoor: { name: string; exitIso: string } | null;
  /** Set when the owner is waiting for a watch. */
  waitlist: { watchName: string; inStock: boolean } | null;
  /** Set when a service falls due soon, or is overdue. */
  serviceDueIso: string | null;
  /** Set when the owner is dormant: the year of the last purchase. */
  dormantSinceYear: number | null;
};

const opening = (s: Pick<DraftSubject, 'firstName' | 'advisorName'>) =>
  `Hello ${s.firstName}, this is ${s.advisorName}, your Tudor client advisor.`;

/** The first message to an owner whose dealer is about to exit. The seed's outreach proposals use the same words. */
export function introDraft(s: { firstName: string; advisorName: string; watchName: string; doorName: string; exitIso: string }): string {
  return `${opening(s)} ${s.doorName} will stop carrying Tudor on ${formatDate(s.exitIso)}. I will look after your ${s.watchName} from here: service, straps and anything new. May I call you this week?`;
}

const writers: Record<OutreachReason, (s: DraftSubject) => string | null> = {
  door_exit: (s) => (s.exitingDoor ? introDraft({ ...s, doorName: s.exitingDoor.name, exitIso: s.exitingDoor.exitIso }) : null),
  waitlist: (s) =>
    s.waitlist
      ? s.waitlist.inStock
        ? `${opening(s)} The ${s.waitlist.watchName} you are waiting for is in stock. Shall I hold one for you this week?`
        : `${opening(s)} The ${s.waitlist.watchName} you are waiting for has not arrived yet, and you are on my list. Is it still the one you want?`
      : null,
  service_due: (s) =>
    s.serviceDueIso
      ? `${opening(s)} Your ${s.watchName} is due for service around ${formatDate(s.serviceDueIso)}. I can arrange pickup and return. Would a call this week suit you?`
      : null,
  dormant: (s) =>
    s.dormantSinceYear
      ? `${opening(s)} It has been a while since your ${s.watchName} in ${s.dormantSinceYear}. I am hosting a short live session on the new references this month. May I send you the invitation?`
      : null,
  follow_up: (s) => `${opening(s)} I look after your ${s.watchName} from here: service, straps and anything new. May I call you this week?`,
};

/** The same order as the next best action: waitlist, exiting door, service, dormant, then a plain follow-up. */
const ORDER: OutreachReason[] = ['waitlist', 'door_exit', 'service_due', 'dormant', 'follow_up'];

/** One draft for one owner. `prefer` is the saved view the advisor is working in; it wins when it applies. */
export function draftFor(s: DraftSubject, prefer?: OutreachReason): { reason: OutreachReason; message: string } {
  for (const reason of prefer ? [prefer, ...ORDER] : ORDER) {
    const message = writers[reason](s);
    if (message) return { reason, message };
  }
  throw new Error('No outreach draft could be written');
}

/** A drafted message goes by text or email: an owner who prefers the phone gets a text asking for a call. */
export function draftChannel(channelPref: string): DraftChannel {
  return channelPref === 'phone' || channelPref === 'text' ? 'text' : 'email';
}
