# Courier Desk, [Message] Spell & Target Defense

## Context
The guild has no generic notification UI. `guild_notifications` already exists (migration 039, `kind` is free text with no CHECK) and the API returns rows, but the only consumer is `GuildPage` (promotion modal), and it only fetches on that page. Most guild events (hunt expiry, refunds, trump-card review, war phases, reports) emit nothing. The brief asks for an in-world delivery system plus a "Hunter's Mark / Reinforce Target" duel mechanic.

Note: the attached file is the same text as the prompt. `AGENTS.md` is stale (describes a scaffold); the real app is the osudz.ppy codebase.

## Spec corrections found in code
- `BEAT_MY_SCORE` forces target = poster's own score (`createHunt`, services/beatmapHunts.ts:374), so the **Hunter's Mark message only fires for `SNIPE_SCORE`** (target is someone else). Reinforce is allowed for either type (target user = `target_score_user_id`).
- Requirements are already forced to the target's mods with `exactMods: true`. Reinforce reuses `qualifyAttempt(requirements, snapshot)` (domain/beatmapHunts/rules.ts:89), so "HD + max N misses" works with no new rule code.
- Importing already requires `score.score > target_score_data.score`; reinforce uses the same "strictly better by score" rule.
- Notifications route: `GET /api/guild/notifications`, `POST /:id/read`. No unread count, no mark-all.
- No party "contract offer" model exists, and there is no leaderboard-rank-change detection. **Deferred** (both): Contract Offer (Accept/Decline) and War Leaderboard Shift.

## Backend (`server/`)
1. **Migration `054_hunt_target_reinforcement.sql`**: `ALTER TABLE beatmap_hunts ADD COLUMN reinforce_count integer NOT NULL DEFAULT 0, ADD COLUMN reinforced_at timestamptz`. (Must be applied to the live DB, same pending state as 052/053.)
2. **`src/services/guildNotifications.ts`** (new): catalog `kind -> {ledger, seal, delivery: inbox|toast|summons, title}` and `notify(client, userId, kind, vars, payload)` wrapping `createNotification` (repos/guild.ts:260). Seals: red = Hunt Ledger, gold = Treasury, blue = War Desk, silver = Party, black = Tribunal. Existing kinds (`GUILD_DEMOTION_WARNING`, `GUILD_RANK_ADJUSTED`, `LOAN_ISSUED`, etc.) are mapped into the catalog, not rewritten.
3. **Repo/route additions** in `repos/guild.ts` / `routes/guild.ts`: `markAllNotificationsRead(userId)`, `POST /notifications/read-all`.
4. **Hunter's Mark**: in `createHunt`, inside the existing transaction after `insertHunt`, for `SNIPE_SCORE`: resolve the target's local user via `findByOsuId`; if found and not the poster, notify `HUNT_TARGET_MARKED` (copy from brief; payload `{huntId, posterName, beatmapTitle, bountyDzp}`, delivery inbox + toast).
5. **Block target self-claim**: in `importHuntScore` (:478) reject when the importing osu id equals `target_score_user_id` (clear error message).
6. **`reinforceHuntTarget(userId, huntId)`** in `services/beatmapHunts.ts` + `POST /api/beatmap-hunts/:id/upgrade-target`:
   - `requireAuth`; load hunt `FOR UPDATE`; must be ACTIVE and unexpired; target hunt type; caller's osu id (`getOsuUserId`) must equal `target_score_user_id`.
   - Fetch via `fetchUserScoresForDifficulty` (services/osu.ts:545); keep scores owned by caller, build snapshots with `scoreSnapshot()`, filter by `qualifyAttempt` and `score > current target`, take the best. Distinct errors for "no new score found", "score doesn't meet requirements", "not better than current target".
   - Repo `reinforceTarget(client, ...)` updates `target_score_id`, `target_score_data`, increments `reinforce_count`, sets `reinforced_at`.
   - Notify (`HUNT_TARGET_REINFORCED`, "The Target Has Reinforced Their Defenses!") the poster and every distinct attempter (new repo helper `listAttemptUserIds`), excluding the target. Existing recorded attempts are not re-evaluated; only future imports face the higher bar.
   - Include `reinforceCount` and target `userId` in the hunt API mapping.
7. **Cheap emit points on existing hooks** (all in-transaction, idempotent via existing settle/refund guards):
   - `expireHunt` (:586): no winner -> poster `HUNT_ESCROW_REFUNDED`; winner -> `HUNT_BOUNTY_WON`; other attempters -> `HUNT_SNIPED` (target hunts) or `HUNT_CHALLENGE_RESULT` with placement/EXP (challenges).
   - `cancelHunt`: no notification.
   - `reconcileDueLoans` sweep: `LOAN_DUE_SOON` once per loan within 24h (dedupe by `payload.loanId`).
   - `reviewTrumpCard` (guildWar.ts:322): `WAR_TRUMP_VERDICT`. `publishWarMaps`/phase change: `WAR_SUMMONS` to the roster. `resolveReport`: `REPORT_RESOLVED` to the reporter.
8. **Tests** (vitest, `vi.hoisted` pattern from `test/guildQuestDesk.test.ts`): catalog mapping; Hunter's Mark only for SNIPE and not self; target import blocked; reinforce rejects non-target / expired / not better / requirements unmet; success updates row and notifies poster + attempters; expiry notifications.

## Frontend (`src/`)
1. **`lib/guildNotifications.ts`** (pure, tested): named `GuildNotification` type (replaces the inline copies in `api/guild.ts` and `lib/guildDemo.ts`), catalog mirror (seal color, ledger label, delivery, action), `groupByDay`, `newSince(prev, next)` for the toast queue, `dominantSeal(unread)`.
2. **`api/guild.ts`**: `readAllNotifications`; **`api/beatmapHunts.ts`**: `reinforceTarget(id)`, `ApiHunt.reinforceCount`, target `userId`.
3. **`components/platform/courier/`** (new):
   - `useCourier(user)`: polls every 30s and on `guildDemoEvent`, holds notifications, unread count, toast queue (only unread items that appear after first load).
   - `CourierDesk.tsx`: envelope-stack button with wax-seal dot in the dominant unread seal color and a count; dropdown ledger (copies the `profileMenuRef` open/close pattern, NavHeader.tsx:111-139) grouped by day, per-item seal, read/mark-all, action button (e.g. "View & Reinforce Target").
   - `MessageSpell.tsx`: bottom-right toasts, glowing spectral glyph, 5s fade, optional short synthesized whisper via WebAudio with a persisted mute toggle in the desk header (off until the user interacts).
   - Summons kinds (promotion, adamantite): toast and inbox action "Answer the Summons" navigate to the guild page where the existing `GuildPromotionModal` fires. No new modal.
4. **Wiring**: `App.tsx` calls `useCourier(platformUser)`, passes `<CourierDesk/>` to a new optional `courierSlot` prop in `NavHeader` (inserted at NavHeader.tsx:~225, between phase badge and auth) and mounts `<MessageSpell/>` after the `GuildWelcomeModal` block (App.tsx:~629). Deep link: action stores the hunt id in `sessionStorage` (`osudz:guild-open-hunt`), navigates to `guild`, and `GuildPage` opens the hunt detail after load.
5. **Target Defense UI** in `GuildHuntDetails.tsx`: new `isTarget` prop (from `GuildPage`, current user's osu id vs `hunt.targetScore.userId`). When true: crimson-bordered, iron-stud banner ("Target Defense Active"), current target stats line, the Import box hidden, a glowing tower-shield "Reinforce Target Score" button using the existing `action()` helper (l.41) and `notice`.
6. **Poster badge** in `GuildPosterPile.tsx` `Paper`: "Reinforced xN" glowing-shield badge, bottom-right (top-left is nail/tear, top-right is the bounty stamp).
7. **Styles** in `guildHall.css`: `.courier-*`, `.message-spell`, `.target-defense-banner`, `.reinforce-button`, `.reinforced-badge`, using the existing parchment/gold tokens plus seal colors. Nav dropdown keeps the slate NavHeader base with parchment ledger entries. Uses `Mail`, `Shield`, `ScrollText` from lucide (`Mail` is new). Voting page and NavHeader styling otherwise untouched.
8. **Mocker sandbox** (`lib/guildDemo.ts`, `GuildDemoBar.tsx`): scenes `courier` (mixed seals, unread) and `marked` (Mocker is the target of a SNIPE hunt, with a toast-triggering notification); handlers for `/guild/notifications/read-all` and `POST /beatmap-hunts/:id/upgrade-target` (bumps score, `reinforceCount`, adds counter notification); extend `guildDemo.test.ts`.

## Verification
- `pnpm test` (server) and `pnpm test:client`, both typechecks, production build.
- Run the dev server in Mocker mode (`?guildDemo=1`): check the `courier` scene (seal dot, ledger, mark-all, toast fade, mute), the `marked` scene (banner, no Import box, Reinforce raises the target, poster shows "Reinforced x1"), and responsive nav at narrow widths.
- Not verifiable here: migration 054 against live PostgreSQL and real osu! API reinforcement (same outstanding live end-to-end gap as 052/053).
