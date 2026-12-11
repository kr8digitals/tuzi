<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Product name and tagline live only in `src/lib/brand.ts`; plans, prices and features live in the database and are read through `pricingQuery` (public) or `admin_catalog` (admins), never hard-coded in pages. Why: the product must be renameable without touching pages, and no page may name a specific institution.
- Signed-in pages live under `src/routes/_authenticated/`, wrap their content in `AppShell`, and call `requireActive` in the loader (`requireOnboarded` for settings; `/activate` and `/admin` have their own checks). Why: students finish the tutor setup chat first, then need a tester seat or a paid period to learn.
- Students' rows are read and written from the browser through `src/lib/data.ts` under row-level security; server code is only for AI calls. Why: one place for queries and no service-role access.
- All AI calls go through `@lovable.dev/ai-gateway` in `src/lib/*.server.ts`, called from `src/lib/ai.functions.ts` or `src/routes/api/chat.ts` (streaming tutor reply as plain text). Why: provider swap stays in one layer.
- Lecture audio is never stored: recordings are cut into short self-contained slices in `use-lecture-recorder`, transcribed, and discarded. Why: privacy rule from the blueprint.
- Study rules (quiz grading, points, streaks, course parsing) live in `src/lib/study.ts` with tests in `src/test/study.test.ts`.
- The tutor chat is one saved conversation per student (no threads); the course picker only sets context for new messages. Why: the blueprint specifies one agent and one chat per student.
- Access rules (tester seat, paid period, launch price) live in `src/lib/access.ts` with tests in `src/test/access.test.ts`; every AI endpoint re-checks access on the server with `callerHasAccess`. Why: the page redirect alone does not stop unpaid use.
- Memberships, roles and launch settings are changed only through `admin_*` database functions that check the admin role; students cannot write them. Why: students must not be able to activate themselves.
- Feature access is decided by the database (`my_access().features`, `has_feature`); client code uses `canUse`, server code `callerCan`. Why: one entitlement engine, no scattered plan checks.
- Launch prices are sent to the browser only while `campaign_active()` is true, and countdowns use the server clock offset from `pricingQuery`. Why: an expired or unstarted offer cannot be obtained by changing the device clock.
- Every `admin_*` function that changes data calls `log_admin`. Why: admin changes must be auditable.
