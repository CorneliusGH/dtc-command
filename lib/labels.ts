// Text labels for coded values in the data. Status is never color alone: every tone here rides with its label.
import type { BadgeTone } from '@/components/ui/Badge';

type Entry = { label: string; tone: BadgeTone };
const of = (map: Record<string, Entry>) => (code: string): Entry =>
  map[code] ?? { label: code.replace(/_/g, ' '), tone: 'neutral' };

export const doorStatus = of({
  active: { label: 'Active', tone: 'legacy' },
  notice_served: { label: 'Notice served', tone: 'warn' },
  winding_down: { label: 'Winding down', tone: 'warn' },
  exited: { label: 'Exited', tone: 'direct' },
  service_partner: { label: 'Service partner', tone: 'info' },
  group_decision: { label: 'Group decision', tone: 'neutral' },
});
export const DOOR_STATUSES = ['active', 'winding_down', 'exited', 'service_partner', 'group_decision'];

export const doorFormat = of({
  independent: { label: 'Independent', tone: 'neutral' },
  regional_chain: { label: 'Regional chain', tone: 'neutral' },
  national_chain: { label: 'National chain', tone: 'neutral' },
  department_store: { label: 'Department store', tone: 'neutral' },
  group_owned: { label: 'Group-owned multi-brand', tone: 'neutral' },
});
export const DOOR_FORMATS = ['independent', 'regional_chain', 'national_chain', 'department_store', 'group_owned'];

export const stage = of({
  resisting: { label: 'Resisting', tone: 'bad' },
  learning: { label: 'Learning', tone: 'warn' },
  practicing: { label: 'Practicing', tone: 'info' },
  champion: { label: 'Champion', tone: 'ok' },
});
export const STAGES = ['resisting', 'learning', 'practicing', 'champion'];

export const role = of({
  regional_sales_director: { label: 'Regional sales director', tone: 'legacy' },
  account_executive: { label: 'Account executive', tone: 'legacy' },
  retail_trainer: { label: 'Retail trainer', tone: 'legacy' },
  merchandiser: { label: 'Merchandiser', tone: 'legacy' },
  regional_dtc_lead: { label: 'Regional DTC lead', tone: 'direct' },
  client_advisor: { label: 'Client advisor', tone: 'direct' },
  market_partner_manager: { label: 'Market partner manager', tone: 'direct' },
  content_expert: { label: 'Content & product expert', tone: 'direct' },
});

export const risk = of({
  low: { label: 'Low', tone: 'ok' },
  medium: { label: 'Medium', tone: 'warn' },
  high: { label: 'High', tone: 'bad' },
});

/** Track status from the monthly review (config/talent.json → trackStatus). */
export const trackStatus = of({
  on_track: { label: 'On track', tone: 'ok' },
  watch: { label: 'Watch', tone: 'warn' },
  off_track: { label: 'Off track', tone: 'bad' },
});

/** The status of one monthly review: a track status, or "Not yet in transition" for a review held before the region's notice. */
export function reviewStatus(review: { status: string; inTransition: boolean }): Entry {
  return review.inTransition ? trackStatus(review.status) : { label: 'Not yet in transition', tone: 'neutral' };
}

/**
 * A role-fit review outcome, worded from its code in config/talent.json → roleFitReview.outcomes.
 * Every outcome carries the same neutral tone: the tool lists the options and recommends none.
 */
export function roleFitOutcome(code: string): Entry {
  const words = code.replace(/_/g, ' ');
  return { label: `${words.charAt(0).toUpperCase()}${words.slice(1)}`, tone: 'neutral' };
}

export const moduleState = of({
  completed: { label: 'Completed', tone: 'ok' },
  in_progress: { label: 'In progress', tone: 'info' },
  not_started: { label: 'Not started', tone: 'neutral' },
});

export const payBridgeState = of({
  not_started: { label: 'Starts at exit', tone: 'neutral' },
  running: { label: 'Running', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
});

export const activityOutcome = of({
  no_answer: { label: 'No answer', tone: 'neutral' },
  replied: { label: 'Replied', tone: 'info' },
  booked: { label: 'Consult booked', tone: 'info' },
  held: { label: 'Held', tone: 'info' },
  purchase: { label: 'Purchase', tone: 'ok' },
  follow_up: { label: 'Follow up', tone: 'warn' },
  declined: { label: 'Declined', tone: 'neutral' },
  logged: { label: 'Logged', tone: 'neutral' },
});

export const clientStatus = of({
  unassigned: { label: 'No advisor', tone: 'bad' },
  assigned: { label: 'Assigned, not contacted', tone: 'warn' },
  contacted: { label: 'Contacted', tone: 'info' },
  engaged: { label: 'Engaged', tone: 'ok' },
  purchased_dtc: { label: 'Bought direct', tone: 'direct' },
  dormant: { label: 'Dormant', tone: 'neutral' },
});
export const CLIENT_STATUSES = ['unassigned', 'assigned', 'contacted', 'engaged', 'purchased_dtc', 'dormant'];

export const consent = of({
  opted_in: { label: 'Opted in', tone: 'ok' },
  unknown: { label: 'Unknown', tone: 'neutral' },
  opted_out: { label: 'Opted out', tone: 'bad' },
});

export const segment = of({
  collector: { label: 'Collector', tone: 'neutral' },
  enthusiast: { label: 'Enthusiast', tone: 'neutral' },
  first_swiss: { label: 'First Swiss watch', tone: 'neutral' },
  gifter: { label: 'Gifter', tone: 'neutral' },
});

export const agent = of({
  outreach: { label: 'Outreach agent', tone: 'neutral' },
  attribution: { label: 'Attribution agent', tone: 'neutral' },
  allocation: { label: 'Allocation agent', tone: 'neutral' },
  coaching: { label: 'Coaching agent', tone: 'neutral' },
  wave_gate: { label: 'Wave gate agent', tone: 'neutral' },
  stock_buyback: { label: 'Stock buyback agent', tone: 'neutral' },
  service_coverage: { label: 'Service coverage agent', tone: 'neutral' },
  assumption_watch: { label: 'Assumption watch agent', tone: 'neutral' },
  talent_review: { label: 'Talent review agent', tone: 'neutral' },
  morning_brief: { label: 'Morning brief agent', tone: 'neutral' },
});

export const proposalStatus = of({
  pending: { label: 'Awaiting a decision', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
  // A role-fit review is not approved or rejected: a leader records an outcome.
  decided: { label: 'Decided', tone: 'info' },
});

export const rejectReason = of({
  wrong_data: { label: 'Wrong data', tone: 'neutral' },
  wrong_timing: { label: 'Wrong timing', tone: 'neutral' },
  relationship_risk: { label: 'Relationship risk', tone: 'neutral' },
  policy: { label: 'Policy', tone: 'neutral' },
  other: { label: 'Other', tone: 'neutral' },
});

/** Confidence in a systems assumption (SYS entries of the register). */
export const systemConfidence = of({
  high: { label: 'High confidence', tone: 'ok' },
  medium: { label: 'Medium confidence', tone: 'warn' },
  low: { label: 'Low confidence', tone: 'neutral' },
  proposed: { label: 'Proposed', tone: 'info' },
});

export const auditAction = of({
  sign_in: { label: 'Sign-in', tone: 'neutral' },
  sign_out: { label: 'Sign-out', tone: 'neutral' },
  persona_switch: { label: 'Persona switch', tone: 'neutral' },
  proposal_approved: { label: 'Proposal approved', tone: 'ok' },
  proposal_rejected: { label: 'Proposal rejected', tone: 'bad' },
  outreach_draft_logged: { label: 'Outreach draft logged', tone: 'info' },
  outreach_batch_logged: { label: 'Outreach drafts logged', tone: 'info' },
  outreach_draft_rejected: { label: 'Outreach draft rejected', tone: 'bad' },
  allocation_client_updated: { label: 'Allocation noted on client', tone: 'info' },
  role_fit_outcome_recorded: { label: 'Role-fit outcome recorded', tone: 'info' },
  demo_reset: { label: 'Demo reset', tone: 'warn' },
});

export const watchVerdict = of({
  holds: { label: 'Holds', tone: 'ok' },
  changed: { label: 'Changed', tone: 'warn' },
  cannot_confirm: { label: 'Cannot confirm', tone: 'neutral' },
});

export const confidence = of({
  high: { label: 'High', tone: 'ok' },
  medium: { label: 'Medium', tone: 'warn' },
  low: { label: 'Low', tone: 'neutral' },
});

export const activityType = of({
  call: { label: 'Call', tone: 'neutral' },
  text: { label: 'Text', tone: 'neutral' },
  email: { label: 'Email', tone: 'neutral' },
  video_consult: { label: 'Video consult', tone: 'neutral' },
  boutique_appt: { label: 'Boutique appointment', tone: 'neutral' },
  event: { label: 'Event', tone: 'neutral' },
  door_visit: { label: 'Door visit', tone: 'neutral' },
  coaching: { label: 'Coaching', tone: 'neutral' },
});

export const channelPref = of({
  phone: { label: 'Phone', tone: 'neutral' },
  text: { label: 'Text', tone: 'neutral' },
  email: { label: 'Email', tone: 'neutral' },
  video: { label: 'Video', tone: 'neutral' },
  boutique: { label: 'Boutique', tone: 'neutral' },
});

export const orderChannel = of({
  dealer: { label: 'Dealer', tone: 'legacy' },
  ecommerce: { label: 'Online store', tone: 'direct' },
  advisor_assisted: { label: 'Advisor-assisted', tone: 'direct' },
  boutique: { label: 'Boutique', tone: 'direct' },
});

export const attribution = of({
  none: { label: 'No advisor credit', tone: 'neutral' },
  personal_link: { label: 'Personal link', tone: 'direct' },
  consult_30d: { label: 'Consult within the window', tone: 'direct' },
  appointment: { label: 'Appointment', tone: 'direct' },
  disputed: { label: 'Credit disputed', tone: 'warn' },
});

export const fulfilledFrom = of({
  central_dc: { label: 'Central distribution', tone: 'neutral' },
  boutique: { label: 'Boutique', tone: 'neutral' },
  repatriated_stock: { label: 'Repatriated dealer stock', tone: 'neutral' },
});

/** Why the outreach agent drafted a message (lib/outreach.ts). */
export const outreachReason = of({
  door_exit: { label: 'Dealer exiting', tone: 'warn' },
  waitlist: { label: 'Waitlist', tone: 'info' },
  service_due: { label: 'Service due', tone: 'info' },
  dormant: { label: 'Re-engage', tone: 'neutral' },
  follow_up: { label: 'Follow-up', tone: 'neutral' },
});

/** Why an owner is on an advisor's list today. */
export const todayReason = of({
  not_contacted: { label: 'Inherited, not contacted', tone: 'warn' },
  waitlist_match: { label: 'Waitlist match', tone: 'ok' },
  service_due: { label: 'Service due', tone: 'info' },
  watch_id: { label: 'Watch ID activated', tone: 'direct' },
});
