# Roadmap

Built: sign-up, tutor setup chat, dashboard, tutor chat, lecture recording and notes → lesson + quiz, library, quizzes with points and streaks, settings.

Built from the 11 Dec amendment: three plans with launch prices and a feature list held in the database, admin-started launch offer with server-clock countdown, admin history log, four admin emails, plan cards on the landing and activate pages.

Open from the amendment (credits ran out mid-way; nothing below is started unless stated):

- Check in the running app: new plan cards, starting and ending the launch offer, admin page, activate page. Only code checks and tests have run.
- Admin: tabs for launch campaign settings (name, length, planned date, banner preview, results), plan and feature editor, sign-up funnel, history list, plan per student. Database functions exist; screens do not.
- Mother Agent map: data builder is in `src/lib/network.ts`; the interactive map screen is not built.
- Resumable tutor setup: columns exist (`onboarding_step`, `onboarding_courses`); the setup chat does not save per step yet.
- Activate page: choosing a plan (`chosen_plan`) and showing the server quote (`price_quote`).
- Tutor upgrade tips: tag parser and cooldown data exist; chat instructions, upgrade card and settings switch are not built.
- Founder answers: see `.lovable/reviews/founder-decisions.md` (confirmed: launch price first month only, 120 hours from Start, storage is total space held, truly unlimited with no hour threshold, Premium support = a person replies within 24 h; none open).
- Paystack checkout and renewals; email (needs an owned domain) and WhatsApp reminders; notification preferences.
- Pro and Premium features themselves (shared catch-up, priority queue, analytics, study plans, offline, customisation, tutorial links, own AI key, exports) are listed as "Soon" and not built.

Earlier open items:

- Audio lessons: the tutor reading lessons aloud, voice choice, voice questions and spoken commands.
- Payments: founder chose "Paystack, later". Prices are confirmed (₦7,500 a month, ₦3,500 first month, no limits). Until Paystack is connected, admins activate students by hand from the admin dashboard; then add checkout on the activate page and a payments record.
- Admin access: waiting for the founder's admin email; add it to the launch settings admin list so that account becomes admin at sign-up.
- Not yet checked in the running app: activate page, admin dashboard, voice (Talk / Listen) in the tutor chat, landing page launch offer.
- Student network: students connecting with each other is advertised as "opening up" but not built.
- Shared class resources: opt-in sharing of anonymised lectures, notifications, flagging and moderation, 12-month expiry.
- Uploads: PDF, slides, images and audio files as study material.
- Research with cited sources, and the "expanded insights" layer.
- Spaced revision reminders and weak-topic tracking.
- Admin area: cost reports and moderation (roles, student list, access and launch settings are built).
- Installable app and offline recording that syncs later.
- Terms of Service and Privacy Policy pages; account deletion and data export.

## 14 Dec handoff from the GitHub build (credits ran out mid-way)

Done in code and database, not yet tried in the running app:
- Payments go through the connected Paystack account: `startPaystackPayment` opens the transaction on the server, the popup resumes it, `confirmPayment` in `src/lib/paystack.server.ts` is the single check, and `/api/public/paystack-webhook` calls it.
- Database: `profiles.agent_voice`; shared-lesson functions `mother_agent_network`, `mother_agent_lessons`, `mother_agent_lesson`, `flag_shared_lesson`, `admin_shared_lessons`, `admin_moderate_lesson`; 12-month expiry and admin hiding of shared lectures; voice benefits (7 / 12 / 20) in the plan feature list.

Still to do, in order:
- Register the Paystack webhook address (dev and published) with Paystack, then make a test payment end to end.
- "I've been activated" should re-check the student's latest pending payment after a page reload.
- Save the chosen voice to `profiles.agent_voice` (Settings still saves on the device only), voice preview button, and refuse voices outside the student's plan in `/api/speak`.
- `src/lib/data.ts` still calls the shared-lesson functions untyped with "not installed" fallbacks; the Network pages and nav gate on `mother_agent` only while the database also allows `shared_catchup`.
- Screens for reporting a shared lesson, admin moderation of shared lessons, and admin "set plan" (use `admin_manage_access` with `set_plan`).
- Tests for `transactionSettles` (`src/lib/payments.ts`) and the voice counts per plan.
- Not started from the handoff: WhatsApp and email lifecycle messages, uploads and storage meter, new question formats with marked written answers, background question generation, durable learning memory, lesson audio player and download, installable/offline app, deleted-data archive, weekly study plan.
