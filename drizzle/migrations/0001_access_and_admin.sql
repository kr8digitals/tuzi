CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE TABLE public.memberships (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_tester boolean NOT NULL DEFAULT false,
  paid_until timestamptz,
  first_paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.memberships TO authenticated;
GRANT ALL ON public.memberships TO service_role;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own membership" ON public.memberships FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  tester_seats integer NOT NULL DEFAULT 10 CHECK (tester_seats >= 0),
  offer_ends_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.app_settings (id) VALUES (true);

-- Sign-up: create the profile and hand out a free tester seat while any are left.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  seats integer;
  taken integer;
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''))
  ON CONFLICT (id) DO NOTHING;
  PERFORM pg_advisory_xact_lock(hashtext('tester_seats'));
  SELECT tester_seats INTO seats FROM public.app_settings LIMIT 1;
  SELECT count(*) INTO taken FROM public.memberships WHERE is_tester;
  INSERT INTO public.memberships (user_id, is_tester)
  VALUES (NEW.id, taken < COALESCE(seats, 0))
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

-- What visitors may see about the launch.
CREATE OR REPLACE FUNCTION public.launch_info()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'tester_seats', s.tester_seats,
    'tester_seats_left', GREATEST(s.tester_seats - (SELECT count(*) FROM public.memberships WHERE is_tester), 0),
    'offer_ends_at', s.offer_ends_at
  ) FROM public.app_settings s LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.launch_info() FROM public;
GRANT EXECUTE ON FUNCTION public.launch_info() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.require_admin()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.require_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.require_admin() TO authenticated, service_role;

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
    'tester_seats', (SELECT tester_seats FROM app_settings LIMIT 1),
    'offer_ends_at', (SELECT offer_ends_at FROM app_settings LIMIT 1)
  ) INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_students()
RETURNS TABLE (
  id uuid, email text, preferred_name text, institution text, department text, level text,
  agent_name text, onboarded boolean, joined_at timestamptz, is_tester boolean, paid_until timestamptz,
  lectures bigint, quizzes_taken bigint, tutor_messages bigint, last_active timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  RETURN QUERY
  SELECT p.id, u.email::text, p.preferred_name, p.institution, p.department, p.level,
    p.agent_name, p.onboarded, p.created_at, COALESCE(m.is_tester, false), m.paid_until,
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

-- _action: 'tester_on' | 'tester_off' | 'add_month' | 'end_paid'
CREATE OR REPLACE FUNCTION public.admin_set_access(_user_id uuid, _action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  INSERT INTO memberships (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  IF _action = 'tester_on' THEN
    UPDATE memberships SET is_tester = true WHERE user_id = _user_id;
  ELSIF _action = 'tester_off' THEN
    UPDATE memberships SET is_tester = false WHERE user_id = _user_id;
  ELSIF _action = 'add_month' THEN
    UPDATE memberships SET paid_until = GREATEST(COALESCE(paid_until, now()), now()) + interval '30 days',
      first_paid_at = COALESCE(first_paid_at, now()) WHERE user_id = _user_id;
  ELSIF _action = 'end_paid' THEN
    UPDATE memberships SET paid_until = now() WHERE user_id = _user_id;
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_settings(_tester_seats integer, _offer_ends_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF _tester_seats < 0 OR _tester_seats > 10000 THEN RAISE EXCEPTION 'Invalid number of seats'; END IF;
  UPDATE app_settings SET tester_seats = _tester_seats, offer_ends_at = _offer_ends_at, updated_at = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_overview(), public.admin_students(), public.admin_set_access(uuid, text), public.admin_update_settings(integer, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview(), public.admin_students(), public.admin_set_access(uuid, text), public.admin_update_settings(integer, timestamptz) TO authenticated, service_role;