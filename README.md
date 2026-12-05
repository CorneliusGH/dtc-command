# DTC Transition Command

A Genpact Agentic Activation concept environment: a hypothetical Tudor US move from authorized dealers to direct-to-consumer, with the wholesale field force redeployed. Synthetic data throughout.

- Spec: [`docs/PRD.md`](docs/PRD.md)
- Build rules: [`CLAUDE.md`](CLAUDE.md)
- Assumptions register: [`config/assumptions.json`](config/assumptions.json)
- World parameters: [`config/world.json`](config/world.json)
- KPI bridge: [`config/kpis.json`](config/kpis.json)

## Run locally (Windows / PowerShell)

```powershell
npm install
vercel env pull .env.local   # after the Vercel + Neon project exists; replaces the whole file
# then add AUTH_SECRET, SEED_USER_EMAIL / SEED_USER_PASSWORD (admin) and REVIEWER_EMAIL / REVIEWER_PASSWORD (viewer) to .env.local (see .env.example)
npm run db:deploy
npm run seed
npm run dev                  # http://localhost:3400
```

## One database

The hosted site (Vercel Production) and `.env.local` use the same Neon database. Anything you run locally against the data shows on the hosted site straight away:

| Command | Effect on the hosted site |
|---|---|
| `npm run seed` | Rebuilds the whole synthetic world there too |
| `npm run demo:reset` | Undoes decisions made since the seed there too |
| `npm run db:deploy` | Applies new migrations there too |

There is no separate production seed. An administrator can also reset from the site itself: user menu, "Reset demo", type RESET.

## Vercel Production variables

Required: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (both set by the Neon integration) and `AUTH_SECRET`.
Optional: `ANTHROPIC_API_KEY` for live coach answers; without it the coach gives prepared answers.
Never set: `PARALLEL_API_KEY`. Research runs locally and the site reads the committed recordings.

*Synthetic data. Not affiliated with or endorsed by Tudor or the Rolex group.*
