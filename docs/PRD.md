# DTC Transition Command — PRD

**What it is.** A working concept environment, built by Genpact's Agentic Activation team, for a hypothetical decision by Tudor to leave multi-brand wholesale in the US and sell direct. The wholesale field force is redeployed, not cut. The tool helps the managers of that field force run the transition, see how each person is doing in the new model, and see how their work moves the direct business. It runs on a synthetic but realistic world: the dealer network, field staff, owners, orders and the systems they live in.

**Who sees it.** An interviewer at Genpact (data and AI leadership) first, then potential clients. It must read as a real internal operations platform, not a slide. A presenter does the narration.

**The thesis.** The hard part of going direct is not the website. It is people who were paid for twenty years to sell to dealers, now asked to win one client at a time. The tool makes the new job easier to do, fairer to measure, and visible, and agents do the legwork while people make every decision.

---

## 1. Scope and framing

- US only. Scenario facts and assumptions live in `config/assumptions.json` (IDs FCT-xx, ASM-xx, SYS-xx). World parameters live in `config/world.json`. **Every number on a screen comes from the seeded data or from these files.**
- The platform is Genpact's concept. Name it "DTC Transition Command". The platform bar shows a small chip: "Concept for Tudor US · synthetic data". **No Tudor logo, crest or brand typeface.** Tudor model names (Black Bay, Pelagos, Ranger, Royal, 1926) may appear; references and prices are illustrative (ASM-19).
- No real people, dealers or clients (ASM-20). Dealer names are invented; check that no invented name matches a real US jeweler or chain. Group-owned retail is shown as "Group-owned multi-brand" with FCT-05 as the citation, never with a store brand name.
- The footer on every page: "Concept environment by Genpact Agentic Activation. Synthetic data: every person, dealer, client and figure is generated. Not affiliated with or endorsed by Tudor or the Rolex group. Facts marked FCT cite public sources."
- "Today" is `world.asOf` (2026-12-04), fixed, America/New_York. Never the browser clock.

## 2. Roles (personas)

One sign-in per viewer (Auth.js credentials). Inside, an **Acting as** switch in the platform bar changes the home page and the default filters. Stored in a cookie. Four personas:

| Persona | Name in the data | Lands on | Cares about |
|---|---|---|---|
| VP Direct to Consumer | Catherine Moreau | Home: national view | Sell-out, margin recapture, wave gates, readiness by region |
| Regional DTC Lead, Northeast | Dana Whitfield | Team | Her 8 people, wave 2 exit gate on 2026-12-22, client coverage |
| Client Advisor, Northeast | Tom Kessler (22-year account executive, resisting) | Clienteling | His book, today's calls, owners from exiting doors |
| Change & Readiness Lead | Priya Shah | Readiness | Mindset stages, academy, attrition risk, pay bridge |

Tom is deliberate: the demo shows the tool from the point of view of the person most stuck in the old model, and what it does to help him.

## 3. Information architecture

Platform bar (product name, persona switch, user menu) on top; a left rail inside the module. Rail order:

1. **Home** — persona-specific "today" page
2. **Transition** — waves, doors, client migration, stock buyback
3. **KPI bridge** — legacy metric → direct metric, with both measured
4. **Team** — the manager's people view
5. **Clienteling** — the advisor workspace
6. **Clients** — client 360 search
7. **Agent console** — proposals awaiting a person
8. **Readiness** — mindset, academy, pay bridge, attrition
9. **Systems** — the systems landscape and data flows
10. **Assumptions** — the register
11. **Audit** — every decision and sign-in

The user menu holds: Engagement brief (§9), Assumptions, Reset demo (admin), Sign out.

## 4. The synthetic world (generator spec)

`npm run seed` builds everything deterministically from a fixed seed (`seedrandom('dtc-command-v1')`) and `config/world.json`. Re-running gives identical data. The seed wipes and reloads in one transaction-safe sequence and prints tie-outs at the end. Schema: `prisma/schema.prisma`.

### 4.1 Time
Weekly history from `historyStart` (2025-06-02) to the week of `asOf`: 79 Monday-start weeks. Announcement week of 2026-06-15. US online store opens 2026-07-13. Q4 runs 2026-10-01 to 2026-12-31; "QTD" means 2026-10-01 to asOf.

### 4.2 Regions and waves
Six regions from `world.regions` with door counts summing to 180. Waves from `world.waves`:
- Wave 1 (Southeast, Texas & South Central): notice 2026-07-01, exited 2026-10-01. Done; its lessons are in the data.
- Wave 2 (Northeast, Mid-Atlantic): notice served 2026-10-15, exit 2027-01-15, **gate review 2026-12-22**. This is "now".
- Waves 3 and 4: not yet noticed.

### 4.3 Dealer doors (180)
Fields per schema. Formats: independent ~55%, regional chain ~20%, national chain ~12%, department store ~6%, group-owned ~7% (about 12 doors, `status = group_decision`, ASM-17). Cities from a fixed list per region (real US cities). Names invented ("Halvorsen Fine Watches", "Kettering & Vale"). Annual sell-in lognormal, chains larger, scaled so the total equals `annualSellInUsd`. Status by wave and date: wave 1 `exited` except 3 in thin markets as `service_partner` (ASM-18); wave 2 `winding_down`; waves 3-4 `active`. Stock: active doors hold about 14 weeks of sell-in; winding-down doors carry stock with a partial buyback; exited doors zero with `buybackUnits` recorded. Also: trained staff, display audit score, DSO days, Watch ID activations, partner-since year, and the account executive who covered it.

### 4.4 Field staff (48)
Per region: 1 regional sales director → Regional DTC Lead; 5 account executives → 4 Client Advisors + 1 Market Partner Manager (manages service partners and remaining doors); 1 retail trainer → Content & Product Expert; 1 merchandiser → Client Advisor. Each has tenure, legacy quota and FY2025 attainment, mindset stage (`resisting | learning | practicing | champion`), readiness 0-100, tool adoption %, academy %, attrition risk, QTD target and book size. Wave 1 regions skew further along. **Northeast is fixed** so the demo is stable:

| Name | Was | Now | Stage | Notes |
|---|---|---|---|---|
| Dana Whitfield | Regional sales director | Regional DTC lead | — | Persona |
| Marcus Bell | Account executive, Manhattan, 9 yrs | Client advisor | Champion | 107% of target |
| Lauren Kim | Account executive, Long Island, 6 yrs | Client advisor | Champion | Fast repeat buyers |
| Priya Raman | Account executive, North Jersey, 7 yrs | Client advisor | Practicing | Near target |
| Tom Kessler | Account executive, Boston, 22 yrs | Client advisor | Resisting | Persona. Still calls former dealer owners; dozens of assigned owners never contacted |
| James O'Connor | Account executive, Upstate NY, 17 yrs | Market partner manager | Resisting | Attrition risk high; converts well when he does consult |
| Angela Ruiz | Retail trainer, Philadelphia | Content & product expert | Practicing | Live sessions drive first-time buyers |
| Sarah Lindqvist | Merchandiser, Boston | Client advisor | Learning | Many consults, weak close on Black Bay |

Readiness is the average readiness score (0-100) of the region's field staff, all eight people including the lead (ASM-11). In Northeast it must land just under the gate of 80, and client coverage for Northeast exiting doors just under 90% (ASM-12), so the wave 2 gate is a live decision.

### 4.5 Owners (about 6,000 known + new direct clients)
Each known owner has an origin door (weighted by sell-in), 1-3 watches (Ownership rows with model, masked serial tail, date, price), segment (`collector | enthusiast | first_swiss | gifter`), consent, Watch ID scanned (~41%, with the activation date), lifetime value, last purchase, service due date, channel preference, next-90-day purchase propensity 0-100, a next-best-action sentence and a status (`unassigned | assigned | contacted | engaged | purchased_dtc | dormant`). Assignment: wave 1 doors ~93% assigned; wave 2 Northeast ~86%, Mid-Atlantic ~91%; waves 3-4 20-40% pre-assigned. Advisors in the resisting stage leave more of their book at `assigned` (never contacted). Direct orders also create new-to-brand clients with no origin door.

### 4.6 Orders (direct)
From launch week, per region, per week: online orders (most unattributed, some via personal link), advisor-assisted orders (from consults; attribution `consult_30d`, `appointment` or `personal_link`), boutique orders (assume 6 brand boutiques: New York, Miami, Dallas, Chicago, Las Vegas, Los Angeles). About 4% of assisted orders are `disputed` (an online checkout after a consult, without the link). Fulfilment from central DC, boutique, or repatriated dealer stock, with days to ship. Margin per ASM-15.

### 4.7 Activity and weekly metrics
- Advisors: individual Activity rows for the last 10 weeks (calls, texts, emails, video consults, boutique appointments, events, plus `door_visit` rows for people still visiting former dealers). Older weeks only as WeeklyStaffMetric.
- WeeklyStaffMetric for every staff member and week: legacy fields (sell-in written, door visits) fade out after the announcement; direct fields (outreach, consults booked/held, conversions, attributed revenue, readiness) ramp after launch, shaped by stage. **Attributed revenue equals the sum of that advisor's attributed orders that week.**
- WeeklyDoorMetric for every door and week: sell-in written against the door and units in stock. **Region sell-in and channel stock equal the sum of their doors each week.**
- WeeklyRegionMetric: sell-in, dealer sell-through units, channel stock, active doors, online / assisted / boutique revenue, sessions, orders, new clients, marketing spend, Watch ID scans, consent captures. **Direct revenue equals the sum of that region's orders that week.**
- The national story the data must tell: direct revenue crosses wholesale sell-in in wave 1 regions around week 10 after launch, and in Northeast in the most recent weeks.

### 4.8 Agent proposals (about 45, from the data)
| Agent | Proposal | Example |
|---|---|---|
| outreach | Introduce an advisor to N owners from a door before it exits, with a drafted message per owner | "Introduce Tom Kessler to 14 owners from Halvorsen Fine Watches before 2027-01-15" |
| attribution | Credit a disputed order to an advisor, with the evidence timeline | "Online order O-004211, Black Bay 58, 6 days after Tom's video consult; no link used" |
| allocation | Serve waitlisted clients from stock | "6 Connecticut waitlist clients can be served from repatriated stock" |
| stock_buyback | Buy back stock from a door on notice | "Buy back 37 units from Kettering & Vale at cost before 2026-12-31" |
| service_coverage | Keep an exiting door as a service intake partner | "Retain Northline Jewelers, Burlington VT: nearest boutique 210 miles" |
| coaching | Pair a resisting advisor with a champion, with shared credit | "Pair Tom Kessler with Marcus Bell for six weeks; 10% shared credit" |
| wave_gate | Go / delay for a market at its gate | "Delay Boston submarket two weeks; rest of Northeast exits on schedule" |
| talent_review | Raise a role-fit review when `config/talent.json → roleFitReview.raiseWhen` holds; outcome chosen by a leader, none pre-selected | "Role-fit review for James O'Connor: off track at the Nov and Dec reviews, academy 85%, coaching since Sep; any change waits for the pay bridge to end" |

Each proposal carries the data that produced it (payload), confidence (`high | medium | low`), impact in USD where stated, and status. Wave 1 proposals are already decided (approved or rejected with reasons) so the audit trail has history; Northeast and Mid-Atlantic proposals are pending.

### 4.9 Tie-outs printed by the seed (and fail loudly if off)
Door count 180; exactly one open role-fit review in Northeast (James O'Connor) and every role-fit review meets `roleFitReview.raiseWhen`; regions' doors match config; total annual sell-in equals config; staff 48 with the role split; every attributed order's advisor exists; weekly attributed revenue equals orders; weekly region direct revenue equals orders; door sell-in and stock by week equal the region figures; Northeast readiness and coverage just under their gates; at least `synth.tieouts.minTrackMovers` people change track status at the latest monthly review, some up and some down, with Sarah Lindqvist moving from Watch to On track and Tom Kessler at Watch in both (people whose results changed pace are listed in `synth.staff.paceChanges`).

## 5. Screens

General rules: dense enterprise screens, tables first, every number traceable. Each page header: title, one-line state (as of date), and action buttons. No explainer paragraphs on working screens.

### 5.1 Home (per persona)
- **VP:** national KPI strip (direct revenue QTD vs wholesale sell-in QTD, gross profit QTD, margin recaptured, active clients, owners known and consented, readiness vs gate), revenue and gross profit for legacy vs direct against the same weeks last year with gross profit per watch (margins from `config/world.json`: ASM-04, ASM-05, ASM-15, ASM-16), so the revenue dip reads against the margin recaptured, the crossover chart (weekly sell-in vs direct, as revenue or gross profit, national and by region small multiples), a link to `/org`, wave timeline with gate status, top 5 pending proposals by impact.
- **Regional lead:** the morning brief (three ranked actions generated from the data by the morning brief agent, each linking to the record), team table, gate status, pending proposals for her region.
- **Advisor:** today's list (calls due, consults booked, waitlist arrivals, owners from exiting doors never contacted), personal attainment vs target, a "your old metrics vs your new ones" strip (door visits falling, consults rising).
- **Change lead:** stage distribution by region, readiness trend, attrition-risk list.

### 5.2 Transition
Wave timeline (four waves, true time scale, gate dates); per region within each wave: doors by status, client coverage vs gate (ASM-12), readiness vs gate (the average readiness score of the region's field staff, ASM-11), stock at doors vs bought back, and the gate status with its decision. The crossover chart, national and by region. Door table with filters (region, wave, status, format). **Door detail** `/transition/[doorId]`: profile, legacy metrics (weekly sell-in history, stock, DSO, display score, trained staff), stock and buyback, owners from this door and their migration status, the staff who covered it (account executive, advisors to its owners, recent visits), the gate decision for its region and submarket, related proposals. Group-owned doors appear as their own decision.

### 5.3 KPI bridge
Twelve rows from `config/kpis.json`. Each row: legacy metric with its measured value (last full year and trend sparkline), the direct metric with its current value and target, why it changes, owner, source system. Region filter. A toggle to show a person's own bridge (for an advisor: door visits and sell-in written → consults, conversions, attributed revenue). This is the mindset tool: it shows people what they were good at and what that becomes.

### 5.4 Team (manager)
Region selector (defaults to persona). Table: person, was → now, stage, attributed QTD vs target, consults per week, conversion, tool adoption, academy, attrition risk, one signal. **Person detail** `/team/[id]`: stage track (resisting → champion), weekly trend of legacy vs direct activity over 79 weeks (the old line fading, the new rising), book summary, recent activity, coaching plan from the coaching agent, academy modules, pending proposals about them.

### 5.4a Organization (executive view)
`/org`, for the VP and the Change & Readiness Lead (VP home links to it). The senior view of who is moving to the new model and who is not. Policy in `config/talent.json` (ASM-23, ASM-24).
- **Org chart**: VP Direct to Consumer, the six Regional DTC Leads, their teams. Each person card: name, was → now, track status as text (`On track | Watch | Off track`) and a momentum arrow. Filter by region, role, status.
- **Talent grid**: 3x3, performance in the new model (columns) by transition momentum (rows), cell names from config. Each dot is a person; click opens the person page. Region filter.
- **Roll-up**: on-track share by region and by new role, with the change since the previous monthly review; a table of the people whose status moved this month, up or down.
- **Role-fit reviews**: people who meet `roleFitReview.raiseWhen` appear here and as `talent_review` proposals in the agent console. The panel shows the evidence (each monthly status, coaching plan, academy, and the pay bridge end date before which no role or pay change takes effect) and the outcome options from config. A leader records the outcome with a note; it writes an AuditEvent. The tool never recommends an exit, and no outcome is pre-selected.
- Status history is derived from WeeklyStaffMetric at each monthly review date; nothing is stored by hand.
- **Story in the data (fixed Northeast):** Tom Kessler is "Needs support" with rising momentum since coaching started (not written off); James O'Connor is off track at 2 consecutive reviews with academy done and coaching since September, so he has one role-fit review (his pay bridge runs to its end date first); Marcus Bell and Lauren Kim lead the change. Nationally, roughly 70% on track, 20% watch, 10% off track, wave 1 regions best.

### 5.5 Clienteling (advisor workspace)
Acting as an advisor (Tom by default). Book with saved views: owners from exiting doors not yet contacted, service due, waitlist, high propensity, dormant. Each row: owner, origin door, watches, last contact, propensity, next best action, channel. Bulk select → "Ask the outreach agent to draft". A draft panel shows the message per owner, editable, with Approve-and-log (writes an Activity and an AuditEvent; nothing is sent anywhere, the UI says "logged" not "sent").

### 5.6 Client 360
`/clients/[id]`: identity, consent, Watch ID status, watches owned (with service dates), origin door and its exit date, advisor, timeline of orders and activities, propensity and next best action, waitlist. Search page `/clients` with filters.

### 5.7 Agent console
Queue grouped by agent, ordered by impact then confidence. **Never hide a group.** Each proposal opens a detail panel: what the agent saw (payload rendered as a table), what it proposes, confidence, impact. Actions: Approve, Reject (structured reasons: `wrong_data | wrong_timing | relationship_risk | policy | other` plus optional note), Edit-then-approve for outreach drafts. Every decision writes an AuditEvent and changes downstream state (e.g. approving a buyback updates the door's buyback units; approving a coaching pair adds an Activity). No auto-approve path, flag or threshold exists.

What approval changes: outreach logs each draft as an Activity ("logged", never sent) with one AuditEvent per draft; attribution credits the order to the advisor and adds it to that week's attributed revenue and conversions; stock buyback adds the units to the door's buyback units; allocation sets the next best action on the waitlisted clients; coaching adds a coaching Activity. Service coverage and wave gate approvals record the decision only: door status and exit dates are part of the scenario. A rejection changes the proposal and nothing else.

Bulk actions in the audit trail: an action that covers several items (approving or rejecting an outreach proposal for a door's owners, approving an allocation for several clients, logging several drafts together from Clienteling) writes one parent AuditEvent (who, what, how many, the door or scope, the reason and note) and one child AuditEvent per item, all carrying the same `batchId` (the parent's own id). `/audit` shows the parent as one line with a count and an expand control; children are nested, never dropped. A filter or date range matches a line when the parent or any child matches. Seeded decision history is grouped the same way, and a tie-out checks that every child has a parent. Advisors read proposals but do not decide them; a regional lead decides only their own region's.

`talent_review` proposals are not decided in the console: the panel links to the Organization page, where a leader records an outcome. A decided talent review has status `decided` with its outcome, never `approved`.

Housekeeping rule: a monthly review dated before the region's notice date, once that notice has been served, shows "Not yet in transition" instead of a track status, everywhere it appears (org history, role-fit evidence, person page), and does not count toward a role-fit review.

### 5.8 Readiness
Stage distribution by region (stacked bars), readiness trend per region vs gate line, academy completion by module, adoption, attrition-risk table, pay bridge status (ASM-14), pulse comments (generated, short).

### 5.9 Systems
A diagram of the assumed landscape (SYS-01..10): SAP S/4HANA, Sales Cloud (legacy accounts), Commerce Cloud, Service Cloud + clienteling app, Marketing Cloud, Watch ID, service management, SuccessFactors, the data platform, and the Genpact agent layer reading the platform and writing only proposals. Each box shows its confidence label and basis. A table lists each data feed, refresh cadence and which screen uses it.

### 5.10 Assumptions
Renders `config/assumptions.json`; values with a `world` key read from `config/world.json`. Each FCT links to its source.

### 5.11 Audit
Every decision, edit, draft logged, persona switch and sign-in, uncapped, newest first, filterable.

## 6. AI coach (live Claude, optional)
A "Ask the coach" drawer available on Home, Team and Clienteling. `POST /api/coach` builds a compact context from the database for the current persona and scope (region stats, team table, the client list in view) and calls Claude (`claude-opus-5-5`, effort `low`) through the Anthropic TypeScript SDK on the server. If `ANTHROPIC_API_KEY` is not set, the coach answers the preset questions from prepared answers computed from the data and says "prepared answer". The key never reaches the browser. The coach proposes; it never changes data. The prompt tells it to check every figure against the context first and write one final answer with no visible corrections. Each signed-in user has a daily cap on live questions (`config/portal.json → coach.dailyLimit`, counted per New York calendar day in `CoachUsage`): past it, preset questions get the prepared answer and typed questions get a "daily limit reached" line, and no model call is made.

## 7. Agents: what is real in this build
Agent outputs (proposals, morning briefs, drafts, coaching plans) are generated deterministically by the seed and by server functions from the data, and labelled with the agent's name. Only the coach makes a live model call. Market signals and assumption checks are real web research, recorded locally with Parallel and cited (§12). The engagement brief says this plainly: in a client build, these agents run on the client's data platform on a schedule.

## 8. Design
Genre: a working enterprise operations portal (Salesforce Lightning / ServiceNow class). Tokens in `app/tokens.css`, the only place a color, font or size is defined. Neutral steel greys, one deep red accent (#9E1B32) for primary actions and the chrome rule, one teal for "direct" series, grey for "legacy" series. Fonts: Inter (UI), a condensed display face for page titles (Barlow Condensed), IBM Plex Mono for IDs. Status is never color alone. Every amount carries "USD". Right-aligned tabular numbers. WCAG AA. Dark mode supported.

## 9. Engagement brief (inside the tool)
`/brief`, from the user menu, printable: the problem framing, the questions to challenge leadership with, the engagement phases (Diagnose 3 weeks → Design 4 → Pilot 8 in Northeast → Scale), what the agents do in a real deployment, and a link to the assumptions register. This is the one page allowed to have prose.

## 10. Hosting
Vercel + Neon Postgres via the Vercel integration. Prisma 6, migrations committed, `vercel-build` runs `prisma migrate deploy` then `next build`. Seeding is an explicit command, never run on install or build. The seed creates or updates two sign-ins by email: the admin from `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` and a viewer from `REVIEWER_EMAIL` / `REVIEWER_PASSWORD`. The viewer uses every screen and persona and records decisions, but never sees "Reset demo", and the reset action refuses anyone who is not an admin. A reset keeps both users. Vercel Production and `.env.local` share one Neon database (confirmed Dec 5, 2026), so a local seed, reset or migration is a production one; there is no `seed:prod`.

## 11. Demo reset
`npm run demo:reset` (built: it undoes each approval's recorded effects) and an admin-only "Reset demo" in the user menu (built: it asks for the word RESET and runs the same function, `lib/data/reset.ts`): reopens every pending-at-seed proposal, removes decisions, logged drafts and audit rows created after seeding, and never touches the seeded world. Writes one AuditEvent.

## 12. Research lane: real market signals (Parallel)
The synthetic world shows the inside of the transition. The research lane brings the outside in: real, cited, dated facts about the market the transition is happening in. It is the one place the demo touches the live web, and it does so the Lyria way: recorded runs, every value cited, people decide.

**Mechanism.** Parallel Task API through the `parallel-web` SDK (docs: https://docs.parallel.ai/task-api/task-quickstart and the Basis framework page for citations). `new Parallel({ timeout, maxRetries })` from `config/research.json`, processor `core`. Each task asks for a JSON output schema with `answer`, `asOfDate`, `items[]` (each with `statement`, `date`, `sourceUrl`, `excerpt`) and `unresolved[]`, so every item carries its own source. `npm run research` runs the tasks locally and writes one recording per task to `research/recordings/<taskId>.json` with the run id, processor, `promptVersion`, recorded date, the output and the basis citations. Recordings are committed, so the hosted demo needs no key.

**12.1 Market signals** (`/signals`, rail item after Transition; top 3 on the VP home as a "Market signals" card). Six tasks from `config/research.json → tasks.signals`: tariff, peer brands going direct, Rolex group retail moves, Swiss watch exports to the US, secondary-market prices for core references, Tudor public news. Each renders as a card: topic, the answer in two lines, the dated items with source links, the register or KPI ids it bears on (for example FCT-07, B12), and "recorded Dec 4, 2026". A signal that bears on a KPI also shows as a source link on that row of the KPI bridge.

**12.2 Assumption watch** (agent console, agent type `assumption_watch`). One task per FCT entry asks whether the statement still holds. `holds` updates nothing and shows a "checked {date}" tick on `/assumptions`. `changed` or `cannot_confirm` becomes a pending proposal with the old statement, the current one, and the sources. Approve records "register update accepted" in the audit; the register file itself is edited by a person. This is the human-in-loop pattern applied to our own assumptions, and it is a live answer to "how do you know your facts are current?"

**As built.** `lib/research/tasks.ts` holds the task list, the output schemas and the recording shape; `lib/research/parallel.ts` is the only door to Parallel; `scripts/research.ts` is the only writer of `research/recordings/`; `lib/research/read.ts` reads recordings for the screens and the seed. Watch tasks are named `WATCH-FCT-xx` and add `verdict` and `currentStatement` to the output. A recording keeps the full input sent, the output, and Parallel's basis per output field (confidence, reasoning, cited pages with title and excerpts). Runs go `concurrency` at a time and are polled every `pollSeconds` (both in `config/research.json`). The recorded date is the real day of the run, because the web is live; staleness is measured against `world.asOf`. The seed turns each watch recording that is not `holds` into a pending `assumption_watch` proposal, numbered after the generated ones so no seeded row changes; a recording made after `world.asOf` is listed as created on `world.asOf`. Signal `links` must name register entries or KPI bridge rows (checked at load).

**12.3 Market context per metro (stretch, off by default).** One task per wave-2 metro (brand boutiques present, competitor boutiques, openings and closures). Shown on door detail. Build only if sessions 1 to 6 finish early.

**Rules.** See CLAUDE.md "Research lane". The key lives in `.env.local` on Andrew's machine only, never in the repo and never in Vercel. If a recording is missing, the card says "Not recorded yet: run npm run research" and nothing else.

---

*Synthetic data. Every person, dealer, client and figure is generated for demonstration. Not affiliated with or endorsed by Tudor or the Rolex group. Facts marked FCT cite public sources as of the dates shown.*
