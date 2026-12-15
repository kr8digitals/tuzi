CREATE TABLE public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  plan text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_plans TO authenticated;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read their own study plans" ON public.study_plans FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Students add their own study plans" ON public.study_plans FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Students change their own study plans" ON public.study_plans FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Students delete their own study plans" ON public.study_plans FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.mother_agent_network()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result json;
BEGIN
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'), false) OR public.has_feature('mother_agent')) THEN
    RAISE EXCEPTION 'Not in your plan' USING ERRCODE = '42501';
  END IF;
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
END; $function$;