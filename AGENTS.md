# OMO HEALTH

Build for ongoing caregiver use. Prioritize data durability, truthful records, accessibility, privacy and recoverability.

- Work in this standalone project. Keep Node 24, pnpm lockfile, strict TypeScript, Vue Composition API, Prettier and ESLint. Read docs/PRD.md and docs/SECURITY.md before changing data flows.
- Keep schema and deterministic reports in domain, Dexie and fixture operations in infrastructure, user actions in app/store.ts, components in app. Add migrations and backup conversion tests for schema changes.
- Never commit patient data, secrets, backup exports, build products or raw logs. Use synthetic fixtures. Validate file bytes, ownership, counts, references and aggregate size before a transaction. No v-html or trackers. Supabase Auth and the owner's dedicated Supabase project are allowed for authenticated sync. Encrypt private records and attachments on the device before upload. Never transmit recovery keys, include server secrets in the client, or expose private files via public URLs. A verified administrator may explicitly publish a separate redacted copy and selected attachments, after preview. Deny other members and guests write access to that showcase. Do not send personal content, identifiers or derived health details to AI providers. The only external AI exception is an explicit demo action sending a fixed sample index to the server for Gemini with built-in synthetic text.
- Preserve prior local and cloud data. Use version checks, reject conflicts without overwrites, provide export/recovery, and test migrations using synthetic accounts. Never copy real cases into test fixtures. Never deploy real records as static assets.
- No diagnosis, medication advice or invented translation. Distinguish caregiver statements, reported assessments and original files. Preserve event IDs, source times, units and unknown values.
- Maintain forest, ivory, sage and charcoal tokens, natural silver tabby imagery, legible mobile forms, keyboard focus and safe areas. Pair every UI string in zh-TW and English. Include report labels and failure states.
- Precache only public shell and synthetic resources. No private API, blob or authentication caching. Update with consent and preserve IndexedDB.
- Run pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm e2e and pnpm audit. Verify offline reload, mobile navigation and print output. Document actual results and limitations. Never publish without authorization.
- Done means working end-to-end flows, accurate translations, safe recovery, updated docs and green checks or a clearly recorded blocker.
- Keep README.md focused on the project itself. Exclude competitions, interviews, application requirements and related links. Keep those materials in separate documents.
