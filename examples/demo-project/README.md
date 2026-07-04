# demo-taskboard-api

A deliberately imperfect fake project. It exists so `npm run demo` (from the
orchestrator repo root) has something realistic to scan and audit.

Planted findings the scanner should surface:

- `.env` present at the root, and no `.gitignore` covering it → security flag
- No tests, no CI, no lockfile → technical-debt and automation flags
- Has a README → small maturity credit

Do not `npm install` or run this project; it's scan fodder.
