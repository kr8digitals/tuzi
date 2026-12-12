CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL REFERENCES public.plans(id),
  amount integer NOT NULL CHECK (amount > 0),
  regular integer NOT NULL,
  launch boolean NOT NULL DEFAULT false,
  days integer NOT NULL DEFAULT 30,
  currency text NOT NULL DEFAULT 'NGN',
  reference text NOT NULL UNIQUE,
  access_code text,
  authorization_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  paystack_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX payments_user_idx ON public.payments (user_id, created_at DESC);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
CREATE POLICY "Students see their own payments" ON public.payments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Starts (or reuses) a pending payment for the signed-in student at the price the server decides.
CREATE OR REPLACE FUNCTION public.begin_payment(_plan text)
RETURNS public.payments
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.plans; first_paid timestamptz; is_launch boolean; price integer; row public.payments; new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT * INTO p FROM plans WHERE id = _plan;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown plan'; END IF;
  SELECT m.first_paid_at INTO first_paid FROM memberships m WHERE m.user_id = auth.uid();
  is_launch := public.campaign_active() AND first_paid IS NULL;
  price := CASE WHEN is_launch THEN p.launch_price ELSE p.price END;
  SELECT * INTO row FROM payments
   WHERE user_id = auth.uid() AND plan = p.id AND status = 'pending' AND amount = price AND launch = is_launch
     AND created_at > now() - interval '6 hours'
   ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN RETURN row; END IF;
  new_id := gen_random_uuid();
  INSERT INTO payments (id, user_id, plan, amount, regular, launch, reference)
  VALUES (new_id, auth.uid(), p.id, price, p.price, is_launch, 'pay-' || new_id::text)
  RETURNING * INTO row;
  UPDATE profiles SET chosen_plan = p.id WHERE id = auth.uid();
  RETURN row;
END; $$;
REVOKE ALL ON FUNCTION public.begin_payment(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.begin_payment(text) TO authenticated;

-- Marks a payment paid and adds its days to the student's plan, once. Server only.
CREATE OR REPLACE FUNCTION public.complete_payment(_reference text, _paystack_id text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE row public.payments; m public.memberships;
BEGIN
  SELECT * INTO row FROM payments WHERE reference = _reference FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF row.status = 'paid' THEN RETURN true; END IF;
  UPDATE payments SET status = 'paid', paid_at = now(), paystack_id = _paystack_id WHERE id = row.id;
  INSERT INTO memberships (user_id) VALUES (row.user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO m FROM memberships WHERE user_id = row.user_id FOR UPDATE;
  UPDATE memberships SET plan = row.plan,
    paid_until = GREATEST(COALESCE(paid_until, now()), now()) + make_interval(days => row.days),
    first_paid_at = COALESCE(first_paid_at, now())
  WHERE user_id = row.user_id;
  INSERT INTO subscription_events (user_id, kind, plan, amount, launch_price, source)
  VALUES (row.user_id, CASE WHEN m.first_paid_at IS NULL THEN 'activated' ELSE 'renewed' END, row.plan, row.amount, row.launch, 'paystack');
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.complete_payment(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_payment(text, text) TO service_role;