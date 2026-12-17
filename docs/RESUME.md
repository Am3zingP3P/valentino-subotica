# Resume point (2026-12-17 ~11:10, usage limit)

Branch `v2-wip` holds everything below; `main` is still the v1 push.

Done and verified:
- FOUNDATION (tokens, primitives, motion library, chrome) — docs/V2-PRIMITIVES.md
- FX3D (ArchPassage scroll 3D, FluidInk) — screenshots /mnt/user-data/outputs/fx3d/
- BOOKING demo mode (zero env vars on Vercel, demo admin button, demo@example.com / valentino-demo) + booking/admin restyle

In progress when stopped (uncommitted work was committed as WIP, may not compile):
- HOME agent: new home page (src/app/[locale]/page.tsx, src/components/site/home/**, messages/*/site.json home keys)
- PAGES agent: Men, Women, Services, Gallery, About, Contact, Team notice, legal, 404
- BOOKING follow-up: signed-cookie journal so the presenter's demo bookings survive across Vercel instances

Next steps:
1. Resume/finish HOME, PAGES, BOOKING journal (see docs/V2-CONTRACT.md for ownership and plans).
2. Delete v1 three scenes once page.tsx no longer imports them (keep capability.ts, gates.ts, scenes/lib/DustMotes.tsx).
3. Clean tsconfig `.next-*` includes; tsc + vitest + next build with zero env.
4. QA all pages 390/768/1440/1920, HU/SR/EN, axe; then merge v2-wip → main and push (Vercel project in am3zingp3p's personal scope, import pending email code).
