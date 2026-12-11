CREATE TABLE public.plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  positioning text NOT NULL DEFAULT '',
  price integer NOT NULL CHECK (price >= 0),
  launch_price integer NOT NULL CHECK (launch_price >= 0),
  storage_gb integer NOT NULL DEFAULT 0 CHECK (storage_gb >= 0),
  priority integer NOT NULL DEFAULT 0,
  rank integer NOT NULL UNIQUE,
  badge text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
INSERT INTO public.plans (id, name, positioning, price, launch_price, storage_gb, priority, rank, badge) VALUES
 ('starter','Starter','Everything you need to never fall behind in one course load.',7500,3500,5,0,1,''),
 ('pro','Pro','For students carrying heavy lab or clinical loads and tight timetables.',12000,5600,10,1,2,'Most chosen'),
 ('premium','Premium','For students who want every feature unlocked and priority support.',25000,11667,30,2,3,'');

CREATE TABLE public.plan_features (
  key text PRIMARY KEY,
  label text NOT NULL,
  detail text NOT NULL DEFAULT '',
  min_plan text NOT NULL REFERENCES public.plans(id),
  live boolean NOT NULL DEFAULT false,
  sort integer NOT NULL DEFAULT 0
);
CREATE INDEX plan_features_min_plan_idx ON public.plan_features (min_plan);
GRANT ALL ON public.plan_features TO service_role;
ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
INSERT INTO public.plan_features (key, label, detail, min_plan, live, sort) VALUES
 ('personal_agent','Your own named AI tutor','Name it, pick its look and how it teaches.','starter',true,10),
 ('study_time','Unlimited study time','Chat with your tutor as much as you need, under fair use.','starter',true,20),
 ('voice_tutoring','Unlimited voice tutoring','Ask out loud and listen to the answer, any day.','starter',true,30),
 ('lecture_recording','Unlimited lecture recording','Record classes and get a full transcript.','starter',true,40),
 ('lessons','Lessons taught from your lectures','Clear notes, a summary and a taught lesson for every class.','starter',true,50),
 ('quizzes','Automatic quizzes','A practice quiz for every lecture, with each answer explained.','starter',true,60),
 ('weak_topics','Weak-topic tracking','Your tutor spots what you find hard and keeps coming back to it.','starter',false,70),
 ('uploads','Storage for your study files','Upload slides, PDFs and notes for your tutor to teach from.','starter',false,80),
 ('shared_catchup','Lecture catch-up from the shared course network','Missed a class? Your tutor finds approved material on the same topic from other students and teaches you from it.','pro',false,110),
 ('priority_processing','Priority lesson processing','Your lessons go to the front of the queue when things are busy.','pro',false,120),
 ('analytics','Progress analytics','See where you are strong, where you are slipping and how your study time adds up.','pro',false,130),
 ('study_plans','Weekly study plans','A plan for the week built from your courses and weak topics.','pro',false,140),
 ('offline_limited','Offline learning for selected lectures','Save chosen lectures to your phone and keep studying without internet.','pro',false,150),
 ('agent_custom','Advanced tutor customisation','Your own picture, theme, personality, study schedule and reminders.','pro',false,160),
 ('voice_custom','More voices and teaching styles','Choose how your tutor sounds and how it explains.','pro',false,170),
 ('mother_agent','Access to the Mother Agent','See what students at other universities are covering that you have not, and learn it with your tutor.','premium',false,210),
 ('tutorial_links','Bring tutorials from YouTube and other sites','Send several links on one topic and get a single, clear lesson with the sources kept.','premium',false,220),
 ('own_ai_key','Bring your own AI brain','Connect your own AI provider key and choose when it is used.','premium',false,230),
 ('offline_full','Unlimited offline learning','Everything you have saved teaches you offline.','premium',false,240),
 ('audio_download','Downloadable lesson audio','Keep lessons as audio files.','premium',false,250),
 ('data_export','Full personal data export','Take all your notes, lessons and results with you.','premium',false,260),
 ('priority_support','Priority support','Your questions are answered first.','premium',false,270);

ALTER TABLE public.app_settings
  ADD COLUMN campaign_name text NOT NULL DEFAULT 'Launch offer',
  ADD COLUMN campaign_hours integer NOT NULL DEFAULT 120 CHECK (campaign_hours BETWEEN 1 AND 1440),
  ADD COLUMN campaign_planned_at timestamptz,
  ADD COLUMN campaign_started_at timestamptz,
  ADD COLUMN campaign_ends_at timestamptz,
  ADD COLUMN campaign_started_by uuid,
  ADD COLUMN upgrade_cooldown_days integer NOT NULL DEFAULT 7 CHECK (upgrade_cooldown_days BETWEEN 1 AND 90),
  ADD COLUMN upgrade_tips_enabled boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.app_settings.offer_ends_at IS 'DEPRECATED: replaced by campaign_started_at / campaign_ends_at';

ALTER TABLE public.memberships ADD COLUMN plan text NOT NULL DEFAULT 'starter' REFERENCES public.plans(id);
CREATE INDEX memberships_plan_idx ON public.memberships (plan);

ALTER TABLE public.profiles
  ADD COLUMN onboarding_step integer NOT NULL DEFAULT 0,
  ADD COLUMN onboarding_courses text NOT NULL DEFAULT '',
  ADD COLUMN chosen_plan text REFERENCES public.plans(id),
  ADD COLUMN upgrade_tips boolean NOT NULL DEFAULT true;
CREATE INDEX profiles_chosen_plan_idx ON public.profiles (chosen_plan);

CREATE TABLE public.subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL,
  plan text REFERENCES public.plans(id),
  amount integer NOT NULL DEFAULT 0,
  launch_price boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'admin',
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_events_user_idx ON public.subscription_events (user_id, created_at DESC);
CREATE INDEX subscription_events_plan_idx ON public.subscription_events (plan);
GRANT SELECT ON public.subscription_events TO authenticated;
GRANT ALL ON public.subscription_events TO service_role;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own subscription history" ON public.subscription_events FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor uuid,
  actor_email text NOT NULL DEFAULT '',
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON public.audit_log (created_at DESC);
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.upgrade_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan text NOT NULL REFERENCES public.plans(id),
  outcome text NOT NULL DEFAULT 'shown',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX upgrade_prompts_user_idx ON public.upgrade_prompts (user_id, created_at DESC);
CREATE INDEX upgrade_prompts_plan_idx ON public.upgrade_prompts (plan);
GRANT SELECT, INSERT, UPDATE ON public.upgrade_prompts TO authenticated;
GRANT ALL ON public.upgrade_prompts TO service_role;
ALTER TABLE public.upgrade_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own upgrade tips" ON public.upgrade_prompts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students record own upgrade tips" ON public.upgrade_prompts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students update own upgrade tips" ON public.upgrade_prompts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.campaign_active()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT campaign_started_at IS NOT NULL AND campaign_ends_at IS NOT NULL
    AND now() >= campaign_started_at AND now() < campaign_ends_at FROM public.app_settings LIMIT 1), false)
$$;
REVOKE EXECUTE ON FUNCTION public.campaign_active() FROM public;
GRANT EXECUTE ON FUNCTION public.campaign_active() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pricing_info()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'server_now', now(),
    'campaign', json_build_object(
      'active', public.campaign_active(),
      'name', s.campaign_name,
      'ends_at', CASE WHEN public.campaign_active() THEN s.campaign_ends_at END),
    'tester_seats', s.tester_seats,
    'tester_seats_left', GREATEST(s.tester_seats - (SELECT count(*) FROM public.memberships WHERE is_tester), 0),
    'plans', (SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'positioning', p.positioning,
        'price', p.price, 'launch_price', CASE WHEN public.campaign_active() THEN p.launch_price END,
        'storage_gb', p.storage_gb, 'badge', p.badge, 'rank', p.rank) ORDER BY p.rank) FROM public.plans p),
    'features', (SELECT json_agg(json_build_object('key', f.key, 'label', f.label, 'detail', f.detail,
        'min_plan', f.min_plan, 'live', f.live) ORDER BY f.sort) FROM public.plan_features f)
  ) FROM public.app_settings s LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.pricing_info() FROM public;
GRANT EXECUTE ON FUNCTION public.pricing_info() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_plan()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN public.has_role(auth.uid(), 'admin')
      OR COALESCE((SELECT m.is_tester FROM public.memberships m WHERE m.user_id = auth.uid()), false)
      THEN (SELECT id FROM public.plans ORDER BY rank DESC LIMIT 1)
    WHEN (SELECT m.paid_until FROM public.memberships m WHERE m.user_id = auth.uid()) > now()
      THEN (SELECT m.plan FROM public.memberships m WHERE m.user_id = auth.uid())
  END
$$;
REVOKE EXECUTE ON FUNCTION public.my_plan() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_plan() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_feature(_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.plan_features f
    JOIN public.plans need ON need.id = f.min_plan
    JOIN public.plans mine ON mine.id = public.my_plan()
    WHERE f.key = _key AND f.live AND mine.rank >= need.rank)
$$;
REVOKE EXECUTE ON FUNCTION public.has_feature(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_feature(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_access()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'is_tester', COALESCE((SELECT m.is_tester FROM public.memberships m WHERE m.user_id = auth.uid()), false),
    'paid_until', (SELECT m.paid_until FROM public.memberships m WHERE m.user_id = auth.uid()),
    'first_paid_at', (SELECT m.first_paid_at FROM public.memberships m WHERE m.user_id = auth.uid()),
    'is_admin', public.has_role(auth.uid(), 'admin'),
    'plan', public.my_plan(),
    'features', COALESCE((SELECT json_agg(f.key ORDER BY f.sort) FROM public.plan_features f
        JOIN public.plans need ON need.id = f.min_plan
        JOIN public.plans mine ON mine.id = public.my_plan()
        WHERE f.live AND mine.rank >= need.rank), '[]'::json),
    'upgrade_tip_due', COALESCE((SELECT s.upgrade_tips_enabled FROM public.app_settings s LIMIT 1), false)
        AND COALESCE((SELECT p.upgrade_tips FROM public.profiles p WHERE p.id = auth.uid()), false)
        AND NOT EXISTS (SELECT 1 FROM public.upgrade_prompts u WHERE u.user_id = auth.uid()
            AND u.created_at > now() - make_interval(days => (SELECT s.upgrade_cooldown_days FROM public.app_settings s LIMIT 1))),
    'server_now', now()
  )
$$;

-- What the signed-in student would pay for a plan right now. The launch price is for a first payment only.
CREATE OR REPLACE FUNCTION public.price_quote(_plan text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.plans; first_paid timestamptz; launch boolean;
BEGIN
  SELECT * INTO p FROM public.plans WHERE id = _plan;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown plan'; END IF;
  SELECT m.first_paid_at INTO first_paid FROM public.memberships m WHERE m.user_id = auth.uid();
  launch := public.campaign_active() AND first_paid IS NULL;
  RETURN json_build_object('plan', p.id, 'amount', CASE WHEN launch THEN p.launch_price ELSE p.price END,
    'launch', launch, 'regular', p.price, 'days', 30);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.price_quote(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.price_quote(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.log_admin(_action text, _details jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.audit_log (actor, actor_email, action, details)
  VALUES (auth.uid(), COALESCE((SELECT u.email::text FROM auth.users u WHERE u.id = auth.uid()), ''), _action, COALESCE(_details, '{}'::jsonb))
$$;
REVOKE EXECUTE ON FUNCTION public.log_admin(text, jsonb) FROM public, anon, authenticated;

DROP FUNCTION IF EXISTS public.admin_set_access(uuid, text);
DROP FUNCTION IF EXISTS public.admin_update_settings(integer, timestamptz);
DROP FUNCTION IF EXISTS public.admin_students();

-- _action: 'tester_on' | 'tester_off' | 'add_month' | 'end_paid' | 'set_plan'
CREATE FUNCTION public.admin_manage_access(_user_id uuid, _action text, _plan text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.memberships; p public.plans; launch boolean; amount integer;
BEGIN
  PERFORM public.require_admin();
  INSERT INTO memberships (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO m FROM memberships WHERE user_id = _user_id;
  IF _action IN ('add_month', 'set_plan') THEN
    SELECT * INTO p FROM plans WHERE id = COALESCE(_plan, m.plan);
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown plan'; END IF;
  END IF;
  IF _action = 'tester_on' THEN
    UPDATE memberships SET is_tester = true WHERE user_id = _user_id;
  ELSIF _action = 'tester_off' THEN
    UPDATE memberships SET is_tester = false WHERE user_id = _user_id;
  ELSIF _action = 'add_month' THEN
    launch := public.campaign_active() AND m.first_paid_at IS NULL;
    amount := CASE WHEN launch THEN p.launch_price ELSE p.price END;
    UPDATE memberships SET plan = p.id,
      paid_until = GREATEST(COALESCE(paid_until, now()), now()) + interval '30 days',
      first_paid_at = COALESCE(first_paid_at, now()) WHERE user_id = _user_id;
    INSERT INTO subscription_events (user_id, kind, plan, amount, launch_price, source, actor)
    VALUES (_user_id, CASE WHEN m.first_paid_at IS NULL THEN 'activated' ELSE 'renewed' END, p.id, amount, launch, 'admin', auth.uid());
  ELSIF _action = 'set_plan' THEN
    UPDATE memberships SET plan = p.id WHERE user_id = _user_id;
    INSERT INTO subscription_events (user_id, kind, plan, source, actor) VALUES (_user_id, 'plan_changed', p.id, 'admin', auth.uid());
  ELSIF _action = 'end_paid' THEN
    UPDATE memberships SET paid_until = now() WHERE user_id = _user_id;
    INSERT INTO subscription_events (user_id, kind, plan, source, actor) VALUES (_user_id, 'ended', m.plan, 'admin', auth.uid());
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
  PERFORM public.log_admin('access.' || _action, jsonb_build_object('user_id', _user_id, 'plan', COALESCE(_plan, m.plan)));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_manage_access(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_access(uuid, text, text) TO authenticated, service_role;

-- _action: 'save' | 'activate' | 'end'
CREATE FUNCTION public.admin_campaign(_action text, _name text DEFAULT NULL, _hours integer DEFAULT NULL, _planned_at timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF _action = 'save' THEN
    IF public.campaign_active() THEN RAISE EXCEPTION 'End the running campaign before changing it'; END IF;
    IF _hours IS NULL OR _hours < 1 OR _hours > 1440 THEN RAISE EXCEPTION 'Length must be between 1 and 1440 hours'; END IF;
    UPDATE app_settings SET campaign_name = COALESCE(NULLIF(trim(_name), ''), campaign_name),
      campaign_hours = _hours, campaign_planned_at = _planned_at, updated_at = now() WHERE id;
  ELSIF _action = 'activate' THEN
    IF public.campaign_active() THEN RAISE EXCEPTION 'The campaign is already running'; END IF;
    UPDATE app_settings SET campaign_started_at = now(), campaign_ends_at = now() + make_interval(hours => campaign_hours),
      campaign_started_by = auth.uid(), updated_at = now() WHERE id;
  ELSIF _action = 'end' THEN
    IF NOT public.campaign_active() THEN RAISE EXCEPTION 'No campaign is running'; END IF;
    UPDATE app_settings SET campaign_ends_at = now(), updated_at = now() WHERE id;
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
  PERFORM public.log_admin('campaign.' || _action, (SELECT jsonb_build_object('name', campaign_name, 'hours', campaign_hours,
    'planned_at', campaign_planned_at, 'started_at', campaign_started_at, 'ends_at', campaign_ends_at) FROM app_settings LIMIT 1));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_campaign(text, text, integer, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_campaign(text, text, integer, timestamptz) TO authenticated, service_role;

CREATE FUNCTION public.admin_save_settings(_tester_seats integer, _upgrade_cooldown_days integer, _upgrade_tips_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF _tester_seats < 0 OR _tester_seats > 10000 THEN RAISE EXCEPTION 'Invalid number of seats'; END IF;
  IF _upgrade_cooldown_days < 1 OR _upgrade_cooldown_days > 90 THEN RAISE EXCEPTION 'Days between tips must be 1 to 90'; END IF;
  UPDATE app_settings SET tester_seats = _tester_seats, upgrade_cooldown_days = _upgrade_cooldown_days,
    upgrade_tips_enabled = _upgrade_tips_enabled, updated_at = now() WHERE id;
  PERFORM public.log_admin('settings.save', jsonb_build_object('tester_seats', _tester_seats,
    'upgrade_cooldown_days', _upgrade_cooldown_days, 'upgrade_tips_enabled', _upgrade_tips_enabled));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_save_settings(integer, integer, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_settings(integer, integer, boolean) TO authenticated, service_role;

CREATE FUNCTION public.admin_update_plan(_id text, _name text, _positioning text, _price integer, _launch_price integer, _storage_gb integer, _badge text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF trim(_name) = '' THEN RAISE EXCEPTION 'A plan needs a name'; END IF;
  IF _price < 0 OR _launch_price < 0 OR _launch_price > _price THEN RAISE EXCEPTION 'The launch price must be between 0 and the regular price'; END IF;
  IF _storage_gb < 0 THEN RAISE EXCEPTION 'Storage cannot be negative'; END IF;
  UPDATE plans SET name = trim(_name), positioning = trim(_positioning), price = _price, launch_price = _launch_price,
    storage_gb = _storage_gb, badge = trim(_badge), updated_at = now() WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown plan'; END IF;
  PERFORM public.log_admin('plan.update', jsonb_build_object('plan', _id, 'price', _price, 'launch_price', _launch_price, 'storage_gb', _storage_gb));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_update_plan(text, text, text, integer, integer, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_plan(text, text, text, integer, integer, integer, text) TO authenticated, service_role;

CREATE FUNCTION public.admin_update_feature(_key text, _min_plan text, _live boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  UPDATE plan_features SET min_plan = _min_plan, live = _live WHERE key = _key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown feature'; END IF;
  PERFORM public.log_admin('feature.update', jsonb_build_object('feature', _key, 'min_plan', _min_plan, 'live', _live));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_update_feature(text, text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_feature(text, text, boolean) TO authenticated, service_role;

CREATE FUNCTION public.admin_audit()
RETURNS TABLE (id uuid, actor_email text, action text, details jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY SELECT a.id, a.actor_email, a.action, a.details, a.created_at FROM audit_log a ORDER BY a.created_at DESC LIMIT 100;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_audit() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_audit() TO authenticated, service_role;

-- Universities, departments and courses in the network, as counts only (no student details).
CREATE FUNCTION public.admin_network()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result json;
BEGIN
  PERFORM public.require_admin();
  SELECT COALESCE(json_agg(r), '[]'::json) INTO result FROM (
    SELECT max(trim(p.institution)) AS institution, max(trim(p.department)) AS department,
      max(upper(trim(c.code))) AS code, max(c.title) AS title,
      count(DISTINCT p.id) AS students, count(DISTINCT l.id) AS lectures
    FROM profiles p
    LEFT JOIN courses c ON c.user_id = p.id
    LEFT JOIN lectures l ON l.course_id = c.id
    WHERE trim(p.institution) <> ''
    GROUP BY lower(trim(p.institution)), lower(trim(p.department)),
      COALESCE(NULLIF(upper(regexp_replace(c.code, '\s+', '', 'g')), ''), lower(trim(c.title)))
  ) r;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_network() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_network() TO authenticated, service_role;

CREATE FUNCTION public.admin_students()
RETURNS TABLE (
  id uuid, email text, preferred_name text, institution text, department text, level text,
  agent_name text, onboarded boolean, onboarding_step integer, chosen_plan text, joined_at timestamptz,
  is_tester boolean, plan text, paid_until timestamptz,
  lectures bigint, quizzes_taken bigint, tutor_messages bigint, last_active timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY
  SELECT p.id, u.email::text, p.preferred_name, p.institution, p.department, p.level,
    p.agent_name, p.onboarded, p.onboarding_step, p.chosen_plan, p.created_at,
    COALESCE(m.is_tester, false), COALESCE(m.plan, 'starter'), m.paid_until,
    (SELECT count(*) FROM lectures l WHERE l.user_id = p.id),
    (SELECT count(*) FROM quiz_attempts q WHERE q.user_id = p.id),
    (SELECT count(*) FROM chat_messages c WHERE c.user_id = p.id AND c.role = 'user'),
    GREATEST(
      (SELECT max(l.created_at) FROM lectures l WHERE l.user_id = p.id),
      (SELECT max(q.created_at) FROM quiz_attempts q WHERE q.user_id = p.id),
      (SELECT max(c.created_at) FROM chat_messages c WHERE c.user_id = p.id))
  FROM profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  LEFT JOIN memberships m ON m.user_id = p.id
  ORDER BY p.created_at DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_students() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_students() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result json;
BEGIN
  PERFORM public.require_admin();
  SELECT json_build_object(
    'students', (SELECT count(*) FROM profiles),
    'new_this_week', (SELECT count(*) FROM profiles WHERE created_at > now() - interval '7 days'),
    'tutors_created', (SELECT count(*) FROM profiles WHERE onboarded),
    'testers', (SELECT count(*) FROM memberships WHERE is_tester),
    'paying', (SELECT count(*) FROM memberships WHERE paid_until > now()),
    'expired', (SELECT count(*) FROM memberships WHERE paid_until <= now()),
    'awaiting_activation', (SELECT count(*) FROM profiles p LEFT JOIN memberships m ON m.user_id = p.id
        WHERE p.onboarded AND NOT COALESCE(m.is_tester, false) AND COALESCE(m.paid_until, '-infinity') <= now()),
    'universities', (SELECT count(DISTINCT lower(trim(institution))) FROM profiles WHERE trim(institution) <> ''),
    'lectures', (SELECT count(*) FROM lectures),
    'recorded_minutes', (SELECT COALESCE(sum(duration_seconds), 0) / 60 FROM lectures),
    'quizzes_taken', (SELECT count(*) FROM quiz_attempts),
    'quiz_average', (SELECT round(avg(score::numeric * 100 / NULLIF(total, 0))) FROM quiz_attempts),
    'tutor_messages', (SELECT count(*) FROM chat_messages WHERE role = 'user'),
    'active_this_week', (SELECT count(DISTINCT user_id) FROM (
        SELECT user_id FROM chat_messages WHERE created_at > now() - interval '7 days'
        UNION ALL SELECT user_id FROM lectures WHERE created_at > now() - interval '7 days'
        UNION ALL SELECT user_id FROM quiz_attempts WHERE created_at > now() - interval '7 days') a),
    'revenue_30d', (SELECT COALESCE(sum(amount), 0) FROM subscription_events WHERE created_at > now() - interval '30 days'),
    'by_plan', (SELECT COALESCE(json_object_agg(pl.id, (SELECT count(*) FROM memberships m WHERE m.plan = pl.id AND m.paid_until > now())), '{}'::json) FROM plans pl),
    'funnel', json_build_object(
      'signed_up', (SELECT count(*) FROM profiles),
      'started_setup', (SELECT count(*) FROM profiles WHERE onboarded OR onboarding_step > 0),
      'studies_given', (SELECT count(*) FROM profiles WHERE onboarded OR onboarding_step >= 8),
      'tutor_named', (SELECT count(*) FROM profiles WHERE onboarded OR onboarding_step >= 9),
      'tutor_created', (SELECT count(*) FROM profiles WHERE onboarded),
      'plan_chosen', (SELECT count(*) FROM profiles p LEFT JOIN memberships m ON m.user_id = p.id
          WHERE p.chosen_plan IS NOT NULL OR m.first_paid_at IS NOT NULL),
      'paid', (SELECT count(*) FROM memberships WHERE first_paid_at IS NOT NULL)),
    'campaign', (SELECT json_build_object(
      'active', public.campaign_active(), 'name', s.campaign_name, 'hours', s.campaign_hours,
      'planned_at', s.campaign_planned_at, 'started_at', s.campaign_started_at, 'ends_at', s.campaign_ends_at,
      'subscriptions', (SELECT count(*) FROM subscription_events e WHERE e.launch_price),
      'revenue', (SELECT COALESCE(sum(e.amount), 0) FROM subscription_events e WHERE e.launch_price),
      'saved', (SELECT COALESCE(sum(pl.price - e.amount), 0) FROM subscription_events e JOIN plans pl ON pl.id = e.plan WHERE e.launch_price),
      'signups', (SELECT count(*) FROM profiles p WHERE s.campaign_started_at IS NOT NULL
          AND p.created_at >= s.campaign_started_at AND p.created_at < s.campaign_ends_at)
    ) FROM app_settings s LIMIT 1),
    'tips', json_build_object(
      'shown', (SELECT count(*) FROM upgrade_prompts),
      'dismissed', (SELECT count(*) FROM upgrade_prompts WHERE outcome = 'dismissed'),
      'opened', (SELECT count(*) FROM upgrade_prompts WHERE outcome = 'opened'),
      'off', (SELECT count(*) FROM profiles WHERE NOT upgrade_tips)),
    'tester_seats', (SELECT tester_seats FROM app_settings LIMIT 1),
    'upgrade_cooldown_days', (SELECT upgrade_cooldown_days FROM app_settings LIMIT 1),
    'upgrade_tips_enabled', (SELECT upgrade_tips_enabled FROM app_settings LIMIT 1),
    'server_now', now()
  ) INTO result;
  RETURN result;
END;
$$;

-- Admin view of the plan catalogue, including launch prices while no campaign runs.
CREATE FUNCTION public.admin_catalog()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN json_build_object(
    'plans', (SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'positioning', p.positioning, 'price', p.price,
        'launch_price', p.launch_price, 'storage_gb', p.storage_gb, 'badge', p.badge, 'rank', p.rank) ORDER BY p.rank) FROM plans p),
    'features', (SELECT json_agg(json_build_object('key', f.key, 'label', f.label, 'detail', f.detail,
        'min_plan', f.min_plan, 'live', f.live) ORDER BY f.sort) FROM plan_features f));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_catalog() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_catalog() TO authenticated, service_role;