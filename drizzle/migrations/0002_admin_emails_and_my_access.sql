ALTER TABLE public.app_settings ADD COLUMN admin_emails text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  seats integer;
  taken integer;
  admins text[];
  is_admin boolean;
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''))
  ON CONFLICT (id) DO NOTHING;
  PERFORM pg_advisory_xact_lock(hashtext('tester_seats'));
  SELECT tester_seats, admin_emails INTO seats, admins FROM public.app_settings LIMIT 1;
  is_admin := lower(COALESCE(NEW.email, '')) = ANY (COALESCE(admins, '{}'));
  IF is_admin THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  SELECT count(*) INTO taken FROM public.memberships WHERE is_tester;
  INSERT INTO public.memberships (user_id, is_tester)
  VALUES (NEW.id, NOT is_admin AND taken < COALESCE(seats, 0))
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_access()
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'is_tester', COALESCE((SELECT m.is_tester FROM public.memberships m WHERE m.user_id = auth.uid()), false),
    'paid_until', (SELECT m.paid_until FROM public.memberships m WHERE m.user_id = auth.uid()),
    'first_paid_at', (SELECT m.first_paid_at FROM public.memberships m WHERE m.user_id = auth.uid()),
    'is_admin', public.has_role(auth.uid(), 'admin'),
    'offer_ends_at', (SELECT s.offer_ends_at FROM public.app_settings s LIMIT 1)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.my_access() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_access() TO authenticated, service_role;