ALTER TABLE public.profiles ADD COLUMN agent_voice text NOT NULL DEFAULT 'tuzi-default';

ALTER TABLE public.lectures ADD COLUMN shared_at timestamptz;
ALTER TABLE public.lectures ADD COLUMN hidden_at timestamptz;
UPDATE public.lectures SET shared_at = created_at WHERE shared;
CREATE INDEX lectures_shared_idx ON public.lectures (shared_at DESC) WHERE shared;

CREATE OR REPLACE FUNCTION public.lectures_sharing_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.hidden_at := NULL;
    NEW.shared_at := CASE WHEN NEW.shared THEN now() END;
    RETURN NEW;
  END IF;
  IF NEW.shared AND NOT OLD.shared THEN NEW.shared_at := now();
  ELSIF NOT NEW.shared THEN NEW.shared_at := NULL;
  ELSE NEW.shared_at := OLD.shared_at;
  END IF;
  IF NEW.hidden_at IS DISTINCT FROM OLD.hidden_at
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN
    NEW.hidden_at := OLD.hidden_at;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.lectures_sharing_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER lectures_sharing_guard BEFORE INSERT OR UPDATE ON public.lectures
  FOR EACH ROW EXECUTE FUNCTION public.lectures_sharing_guard();

CREATE TABLE public.lesson_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lecture_id uuid NOT NULL REFERENCES public.lectures(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lecture_id, user_id)
);
CREATE INDEX lesson_flags_user_idx ON public.lesson_flags (user_id);
GRANT SELECT ON public.lesson_flags TO authenticated;
GRANT ALL ON public.lesson_flags TO service_role;
ALTER TABLE public.lesson_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students see own reports, admins see all" ON public.lesson_flags FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

-- Who may use the shared network: admins, or a plan that includes it.
CREATE OR REPLACE FUNCTION public.can_use_network()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(public.has_role(auth.uid(), 'admin'), false)
      OR public.has_feature('shared_catchup') OR public.has_feature('mother_agent')
$$;
REVOKE ALL ON FUNCTION public.can_use_network() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_network() TO authenticated;

CREATE OR REPLACE FUNCTION public.mother_agent_network()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result json;
BEGIN
  IF NOT public.can_use_network() THEN RAISE EXCEPTION 'Not in your plan' USING ERRCODE = '42501'; END IF;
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
END; $$;
REVOKE ALL ON FUNCTION public.mother_agent_network() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mother_agent_network() TO authenticated;

CREATE OR REPLACE FUNCTION public.mother_agent_lessons(_search text DEFAULT '')
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result json; q text := '%' || lower(trim(COALESCE(_search, ''))) || '%';
BEGIN
  IF NOT public.can_use_network() THEN RAISE EXCEPTION 'Not in your plan' USING ERRCODE = '42501'; END IF;
  SELECT COALESCE(json_agg(r), '[]'::json) INTO result FROM (
    SELECT l.id, l.title, l.topic, l.summary, l.created_at,
      NULLIF(upper(trim(c.code)), '') AS course_code, c.title AS course_title,
      NULLIF(trim(p.institution), '') AS institution, NULLIF(trim(p.department), '') AS department
    FROM lectures l
    JOIN profiles p ON p.id = l.user_id
    LEFT JOIN courses c ON c.id = l.course_id
    WHERE l.shared AND l.hidden_at IS NULL AND l.lesson <> ''
      AND l.shared_at > now() - interval '12 months'
      AND (lower(l.title) LIKE q OR lower(l.topic) LIKE q OR lower(COALESCE(c.code, '')) LIKE q
           OR lower(COALESCE(c.title, '')) LIKE q OR lower(p.institution) LIKE q)
    ORDER BY l.shared_at DESC LIMIT 100
  ) r;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.mother_agent_lessons(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mother_agent_lessons(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.mother_agent_lesson(_lecture_id uuid)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result json;
BEGIN
  IF NOT public.can_use_network() THEN RAISE EXCEPTION 'Not in your plan' USING ERRCODE = '42501'; END IF;
  SELECT row_to_json(r) INTO result FROM (
    SELECT l.id, l.title, l.topic, l.summary, l.lesson, l.created_at,
      NULLIF(upper(trim(c.code)), '') AS course_code, c.title AS course_title,
      NULLIF(trim(p.institution), '') AS institution, NULLIF(trim(p.department), '') AS department
    FROM lectures l
    JOIN profiles p ON p.id = l.user_id
    LEFT JOIN courses c ON c.id = l.course_id
    WHERE l.id = _lecture_id AND l.shared AND l.hidden_at IS NULL AND l.lesson <> ''
      AND l.shared_at > now() - interval '12 months'
  ) r;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.mother_agent_lesson(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mother_agent_lesson(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.flag_shared_lesson(_lecture_id uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.can_use_network() THEN RAISE EXCEPTION 'Not in your plan' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM lectures WHERE id = _lecture_id AND shared) THEN
    RAISE EXCEPTION 'Lesson not found';
  END IF;
  INSERT INTO lesson_flags (lecture_id, user_id, reason)
  VALUES (_lecture_id, auth.uid(), left(trim(COALESCE(_reason, '')), 500))
  ON CONFLICT (lecture_id, user_id) DO UPDATE SET reason = EXCLUDED.reason, created_at = now();
END; $$;
REVOKE ALL ON FUNCTION public.flag_shared_lesson(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.flag_shared_lesson(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_shared_lessons()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result json;
BEGIN
  PERFORM public.require_admin();
  SELECT COALESCE(json_agg(r), '[]'::json) INTO result FROM (
    SELECT l.id, l.title, l.topic, l.shared_at, l.hidden_at,
      (l.shared_at <= now() - interval '12 months') AS expired,
      NULLIF(upper(trim(c.code)), '') AS course_code,
      NULLIF(trim(p.institution), '') AS institution,
      (SELECT count(*) FROM lesson_flags f WHERE f.lecture_id = l.id) AS reports,
      (SELECT COALESCE(json_agg(f.reason ORDER BY f.created_at DESC), '[]'::json)
         FROM lesson_flags f WHERE f.lecture_id = l.id AND f.reason <> '') AS reasons
    FROM lectures l
    JOIN profiles p ON p.id = l.user_id
    LEFT JOIN courses c ON c.id = l.course_id
    WHERE l.shared
    ORDER BY (SELECT count(*) FROM lesson_flags f WHERE f.lecture_id = l.id) DESC, l.shared_at DESC
    LIMIT 300
  ) r;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.admin_shared_lessons() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_shared_lessons() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_lesson(_lecture_id uuid, _action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  PERFORM public.require_admin();
  IF _action = 'hide' THEN
    UPDATE lectures SET hidden_at = now() WHERE id = _lecture_id;
  ELSIF _action = 'restore' THEN
    UPDATE lectures SET hidden_at = NULL WHERE id = _lecture_id;
    DELETE FROM lesson_flags WHERE lecture_id = _lecture_id;
  ELSIF _action = 'unshare' THEN
    UPDATE lectures SET shared = false WHERE id = _lecture_id;
  ELSE
    RAISE EXCEPTION 'Unknown action';
  END IF;
  PERFORM public.log_admin('shared_lesson.' || _action, jsonb_build_object('lecture_id', _lecture_id));
END; $$;
REVOKE ALL ON FUNCTION public.admin_moderate_lesson(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_lesson(uuid, text) TO authenticated;