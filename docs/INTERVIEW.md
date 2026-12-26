# Ritual | Interview questions and concise answers

My recommendation: Focus particularly on questions 10, 18, 24, 25, 27 and 32. These demonstrate engineering understanding beyond basic CRUD development. 

[Live app](https://ritual-saswat.vercel.app) · [Deployed source](../standalone/) · [Database schema](../standalone/schema.sql)

Based on [revision 03bd21a](https://github.com/SaswatChandan/Ritual/tree/03bd21a2fdcf8f39258400331e4ae35708842ecb/standalone). Use these answers as rehearsal notes. Describe only work you can demonstrate, and distinguish AI-assisted implementation from decisions you made yourself.

## 1. How would you explain Ritual in 45 seconds?

> I wanted to log a habit on my phone and see the same progress on my laptop. I built Ritual, a responsive habit tracker where people choose repeat days, check off habits in one tap and review weekly or monthly progress. It uses React and Vite on Vercel, with Supabase for authentication and PostgreSQL storage. The most interesting problem was what happens when two devices edit the same data. Each save checks the version the device originally read. If another device has saved first, Ritual warns the user instead of silently overwriting that change. The trade-off is that even unrelated edits can conflict, so I’d next separate individual check-ins into their own rows.

## 2. How is it different from other trackers?

> Calendar views and sync are common. My design focuses on the gap between planning and logging. If I schedule gym only on Monday, Wednesday and Friday, taking Tuesday off doesn’t lower the score. I can select a low day in the chart, see exactly what was due, and correct a missed entry. I can show that flow in under a minute.

Avoid claiming that competitors lack these features. The defensible story is how the workflow fits a specific user and how you handled its edge cases.

## 3. Can you demonstrate it?

Use a demo account with several days of sample history. Avoid showing personal records or credentials.

1. **0–15 seconds.** Show Today, the completion count and a habit with selected weekdays. Tap once and point to the updated percentage.
2. **15–30 seconds.** Open Insights → Month. Select a past day and explain the denominator.
3. **30–45 seconds.** Refresh a second signed-in browser and show the same record.
4. **45–60 seconds.** Explain the stale-save example in question 10. Rehearse it separately because switching windows can refresh the data automatically.

## Architecture and ownership

| Interview question | Concise answer |
|---|---|
| 4. What did you personally contribute? | I defined the cross-device use case, chose the product flows and directed iterations on mobile layout, charts and account access. I used AI for implementation and testing assistance. I can walk through the save path and explain its limitations. Adjust this answer to match your actual work. |
| 5. Why React and Vite? | React lets the list, totals and charts render from shared state. Vite builds a static frontend that Vercel can serve. A personal dashboard has little need for server-rendered search content. |
| 6. Where is the backend? | The deployed frontend calls Supabase Auth and its database API through the JavaScript SDK. PostgreSQL enforces access policies. Vercel serves the frontend. |
| 7. Why does the repository also contain a server route? | The root contains the earlier hosted version. The Vercel app uses the standalone directory. Its request("/api", …) calls a JavaScript adapter passed into the component, not the root server route. |
| 8. Why Supabase over a custom API? | It provided accounts, PostgreSQL and per-user policies quickly. The trade-off is reliance on provider configuration and limits. I’d add server-side code for privileged operations and complex validation. |
| 9. Why use React refs? | A ref holds the current version, a save lock and a read sequence number across renders. UI state handles visible changes such as the spinner and checked rows. The lock takes effect immediately, before another render. |

### 10. What if a phone and laptop save simultaneously?

Both load version 7. The phone completes “Read” and writes version 8. The laptop tries to complete “Gym” using version 7. Its update matches zero rows. The adapter reports a conflict, the UI restores its previous state and the user must reload and reapply the edit.

Equivalent SQL for an existing journal, simplified for explanation:

```sql
UPDATE public.ritual_journals
SET items = :next_items, version = :expected_version + 1
WHERE owner = :user_id AND version = :expected_version
RETURNING version;
```

The database evaluates the condition as part of the write. A separate read followed by an unconditional update would leave a race. This check is part of the app’s write path. The database policy independently restricts ownership.

| Follow-up | Concise answer |
|---|---|
| 11. What if both devices create the first row? | The owner is the primary key. Only one insert wins. The adapter handles the duplicate-key error 23505 as a conflict. |
| 12. Is sync real time? | No. The app reads on load and on window focus when the habit editor is closed. Refresh also works. The 30-second timer updates the date, not the database. |
| 13. What makes a check-in feel instant? | Optimistic UI. React displays the proposed state before the network finishes. A failed save restores the previous view and asks for a reload. |
| 14. What if the server commits but the response is lost? | The UI can roll back even though the database saved. Reload first. A future design should send an explicit desired state and an operation ID so retries cannot accidentally toggle twice. |
| 15. Can a late read overwrite newer UI state? | A sequence number identifies the latest read. Starting a save invalidates older reads, and a lock prevents overlapping saves in one component. Cross-device conflicts still require the version check. |
| 16. Does it work offline? | There is no durable offline queue. I’d use IndexedDB for pending changes, show pending status, then replay idempotent operations after reconnecting. |

## Data model and analytics

### 17. What is stored in PostgreSQL?

One journal row per user contains an owner UUID, an array of habits in JSONB and a positive integer version. Each habit stores a name, icon, repeat weekdays, start date and completed dates. Covers are stored separately. The theme preference stays in the browser.

### 18. How is progress calculated?

**Completion = completed scheduled occurrences ÷ scheduled occurrences through today × 100.**

| Day | Completed | Scheduled |
|---|---:|---:|
| Monday | 1 | 1 |
| Tuesday | 1 | 3 |
| Wednesday, rest day | 0 | 0 |
| Total | 2 | 4 |

The correct period score is **50%**. Averaging Monday’s 100% and Tuesday’s 33% gives about 67%, which weights days equally despite different workloads. Future dates, rest days and dates before a habit starts contribute nothing. With zero scheduled occurrences, show an empty state.

| Interview question | Concise answer |
|---|---|
| 19. Why JSONB? | A single read loads a small personal journal. The downside is rewriting the whole array for one tap, growing payloads and conflicts between unrelated habits. |
| 20. What happens if I change a schedule? | The current schedule is applied to past dates too, so historical totals can change. I’d store schedules with effective dates. Deleting a habit also removes its history, so I’d offer archiving. |
| 21. How do you handle time zones? | Dates use the device’s local calendar. Two devices in different zones can disagree near midnight. I’d store a preferred IANA time zone, the intended local day and a UTC event timestamp. |
| 22. What is the chart’s time complexity? | For D displayed days, H habits and up to C completion dates per habit, repeated array membership checks can cost O(D × H × C). Building sets once reduces expected membership work to O(H × C + D × H). |
| 23. How would you calculate streaks? | Walk backward over scheduled days, skip rest days and stop at the first missed due day. Keep today pending until it ends. This would be a new feature. |

### 24. How would you redesign the schema?

| Proposed table | Key fields | Purpose |
|---|---|---|
| habits | id, owner_id, name, start_date, archived_at | Stable identity even after a rename |
| schedules | habit_id, weekday, valid_from, valid_to | Reconstruct what was due on a past day |
| check_ins | habit_id, local_date, completed_at | One completion per habit per local date |

Use a unique constraint on (habit_id, local_date). Mark complete with an idempotent insert and undo by deleting that day’s row. Authorize child records through the owning habit. Backfill from JSONB, compare totals per user and period, and keep the old data until verification passes. Old schedule changes were never recorded, so a migration cannot reconstruct them.

## Security, testing and product decisions

| Interview question | Concise answer |
|---|---|
| 25. How are users isolated? | PostgreSQL row-level security checks the authenticated user ID against the owner for reads and writes. A client-side filter alone would be insufficient. |
| 26. Is the frontend Supabase key secret? | The browser uses a publishable key. Authorization depends on the session, table grants and database policies. A service-role key must never be included in a frontend build. |
| 27. What production issue did you encounter? | Friends hit email delivery restrictions with magic links. Password registration removed that dependency for ordinary logins. Email ownership is currently unverified and recovery is limited. Before wider release I’d configure a sender, verify addresses and test recovery. |
| 28. What does the wallpaper feature cost? | The browser resizes and compresses the image, then stores a JPEG data URL in a private row. At scale I’d use private object storage and short-lived access links to reduce database size and transfer overhead. |
| 29. What did you actually test? | Two temporary accounts tested signup, password login and isolation of journal and cover reads. Responsive checks used sample records at seven viewport sizes. Those checks do not establish real-user completion time or load capacity. |
| 30. How would you test concurrency? | Load the same version into two independent clients and submit different changes simultaneously. Assert one success, one conflict, a single version increment and no silent overwrite. Repeat for the first insert. |
| 31. How would you improve accessibility? | The UI has keyboard focus cues, pressed states and reduced-motion support. Next I’d test with TalkBack, check contrast over custom photos and offer a text summary of chart values. |
| 32. Can it handle 100,000 users? | I haven’t load-tested that. I’d distinguish registered users from concurrent writers, model peak traffic and measure p95 latency, conflict rate, payload size and database load before choosing optimizations. |
| 33. How would you use your .NET experience here? | For a future API I’d use ASP.NET Core with EF Core and PostgreSQL. Validate the signed-in identity, enforce ownership, and expose PUT and DELETE for a habit’s daily check-in. Keep one deployable service until scaling evidence justifies splitting it. |
| 34. Is Ritual on Google Play? | It is a deployed web app. Android packaging, native testing, account deletion and a Play Store release are future work. |

## 35. What would you improve first?

> First, verified signup and recovery so people can reliably regain access. Second, separate check-in rows and schedule history so unrelated changes can coexist and historical reports stay accurate. Third, offline support for unreliable connections. I’d measure successful sign-ins, save failures, conflict frequency and time to first check-in before adding more features.

## Five-minute code review before the interview

- [main.jsx](../standalone/src/main.jsx) — trace the auth listener and journal adapter. Find the conditional update and explain the locally constructed 409 response.
- [Ritual.tsx](../standalone/src/Ritual.tsx) — find read, save, list and count. Explain the difference between immediate UI updates and database confirmation.
- [schema.sql](../standalone/schema.sql) and [covers.sql](../standalone/covers.sql) — explain why the owner key, grants and policies solve different problems.
- [Appearance.jsx](../standalone/src/Appearance.jsx) — explain what syncs between devices and what stays local.
- [Project setup](../standalone/README.md) — review the production build and configuration.

**Final rehearsal:** Close the guide. Explain the version-7 race, calculate the 50% example and name one limitation you would fix first. If any answer feels memorized, open the corresponding file and trace it again.
