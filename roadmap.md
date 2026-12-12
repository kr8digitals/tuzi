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
