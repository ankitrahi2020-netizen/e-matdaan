-- ============================================================================
-- E-Matdaan: Database Schema, Auth Roles, RLS & Ledger Integrity (Prompt A)
-- Academic Prototype: "The Future of Democracy: Online Voting Systems"
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'trustee', 'voter');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.election_status AS ENUM ('draft', 'open', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.block_status AS ENUM ('active', 'superseded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. TABLES
CREATE TABLE IF NOT EXISTS public.app_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  demo_mode boolean NOT NULL DEFAULT true,
  initialized boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id, demo_mode, initialized)
VALUES (1, true, false)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.elections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  post text NOT NULL,
  status public.election_status NOT NULL DEFAULT 'draft',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  allow_revote boolean NOT NULL DEFAULT true,
  live_results boolean NOT NULL DEFAULT true,
  public_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  name text NOT NULL,
  party text NOT NULL DEFAULT '',
  symbol_emoji text NOT NULL DEFAULT '🗳️',
  manifesto text NOT NULL DEFAULT '',
  photo_url text,
  is_nota boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
);

-- Demo only: production would use an HSM/KMS and split the key among trustees with threshold cryptography.
CREATE TABLE IF NOT EXISTS public.election_secrets (
  election_id uuid PRIMARY KEY REFERENCES public.elections(id) ON DELETE CASCADE,
  private_key_pkcs8 text NOT NULL,
  pepper text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE(user_id, role)
);

CREATE TABLE IF NOT EXISTS public.voters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  voter_code text NOT NULL,
  full_name text NOT NULL,
  -- SHA-256 of (last4 || voter_code); NEVER store real Aadhaar numbers
  aadhaar_last4_hash text NOT NULL,
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  registered_at timestamptz,
  biometric_enrolled boolean NOT NULL DEFAULT false,
  has_voted boolean NOT NULL DEFAULT false,
  otp_verified_at timestamptz,
  cast_count integer NOT NULL DEFAULT 0,
  UNIQUE(election_id, voter_code)
);

CREATE TABLE IF NOT EXISTS public.otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ballot_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  idx integer NOT NULL,
  ts_ms bigint NOT NULL,
  pseudonym text NOT NULL,
  ciphertext text NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  status public.block_status NOT NULL DEFAULT 'active',
  UNIQUE(election_id, idx)
);

CREATE TABLE IF NOT EXISTS public.trustee_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  trustee_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  approved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(election_id, trustee_user_id)
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid REFERENCES public.elections(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_role text NOT NULL,
  event_type text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid REFERENCES public.elections(id) ON DELETE CASCADE,
  type text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  message text NOT NULL,
  simulated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.server_nodes (
  id text PRIMARY KEY,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('up', 'down')) DEFAULT 'up'
);

INSERT INTO public.server_nodes (id, name, status) VALUES
  ('node-1', 'Node 1 — Mumbai Primary', 'up'),
  ('node-2', 'Node 2 — Delhi Failover', 'up'),
  ('node-3', 'Node 3 — Bengaluru Edge', 'up')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.tamper_backups (
  block_id uuid PRIMARY KEY REFERENCES public.ballot_blocks(id) ON DELETE CASCADE,
  original_ciphertext text NOT NULL
);

-- Security-invoker masked view for admin voter roll
CREATE OR REPLACE VIEW public.voter_roll_admin
WITH (security_invoker = true) AS
SELECT
  id,
  election_id,
  left(voter_code, 5) || '***' || right(voter_code, 2) AS masked_voter_code,
  full_name,
  (registered_at IS NOT NULL) AS registered,
  has_voted
FROM public.voters;

-- SECURITY DEFINER role helper (avoids recursive RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES (Default = DENY)
-- ============================================================================
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ballot_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trustee_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tamper_backups ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES
-- ============================================================================

-- app_settings: Public SELECT; only admin UPDATE
DROP POLICY IF EXISTS "app_settings_public_select" ON public.app_settings;
CREATE POLICY "app_settings_public_select" ON public.app_settings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "app_settings_admin_update" ON public.app_settings;
CREATE POLICY "app_settings_admin_update" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- elections: Public SELECT; admin INSERT/UPDATE
DROP POLICY IF EXISTS "elections_public_select" ON public.elections;
CREATE POLICY "elections_public_select" ON public.elections
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "elections_admin_insert" ON public.elections;
CREATE POLICY "elections_admin_insert" ON public.elections
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "elections_admin_update" ON public.elections;
CREATE POLICY "elections_admin_update" ON public.elections
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- candidates: Public SELECT; admin INSERT/UPDATE/DELETE (DELETE blocked once election != 'draft')
DROP POLICY IF EXISTS "candidates_public_select" ON public.candidates;
CREATE POLICY "candidates_public_select" ON public.candidates
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "candidates_admin_insert" ON public.candidates;
CREATE POLICY "candidates_admin_insert" ON public.candidates
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "candidates_admin_update" ON public.candidates;
CREATE POLICY "candidates_admin_update" ON public.candidates
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "candidates_admin_delete_draft_only" ON public.candidates;
CREATE POLICY "candidates_admin_delete_draft_only" ON public.candidates
  FOR DELETE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    AND EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = candidates.election_id AND e.status = 'draft'
    )
  );

-- election_secrets: RLS enabled, NO policies (service_role only)
-- otp_challenges: RLS enabled, NO policies (service_role only)
-- tamper_backups: RLS enabled, NO policies (service_role / SECURITY DEFINER only)

-- user_roles: user can SELECT own rows; only admin can manage
DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "user_roles_admin_insert" ON public.user_roles;
CREATE POLICY "user_roles_admin_insert" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "user_roles_admin_delete" ON public.user_roles;
CREATE POLICY "user_roles_admin_delete" ON public.user_roles
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- voters: voter SELECT own row only, no client INSERT/UPDATE/DELETE
-- Admins read masked data via SECURITY DEFINER RPC or masked view; we allow admin SELECT via view only when needed
DROP POLICY IF EXISTS "voters_select_own" ON public.voters;
CREATE POLICY "voters_select_own" ON public.voters
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Secure RPC for admin masked voter roll (ensures admins never read raw aadhaar_last4_hash)
CREATE OR REPLACE FUNCTION public.get_masked_voter_roll(p_election_id uuid)
RETURNS TABLE (
  id uuid,
  masked_voter_code text,
  full_name text,
  registered boolean,
  has_voted boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  RETURN QUERY
  SELECT
    v.id,
    left(v.voter_code, 5) || '***' || right(v.voter_code, 2),
    v.full_name,
    (v.registered_at IS NOT NULL),
    v.has_voted
  FROM public.voters v
  WHERE v.election_id = p_election_id
  ORDER BY v.voter_code;
END;
$$;

-- ballot_blocks: Public SELECT so anyone can audit; NO insert/update/delete policies
DROP POLICY IF EXISTS "ballot_blocks_public_select" ON public.ballot_blocks;
CREATE POLICY "ballot_blocks_public_select" ON public.ballot_blocks
  FOR SELECT USING (true);

-- trustee_approvals: Trustees INSERT own row; admins & trustees SELECT
DROP POLICY IF EXISTS "trustee_approvals_select" ON public.trustee_approvals;
CREATE POLICY "trustee_approvals_select" ON public.trustee_approvals
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'trustee'));
DROP POLICY IF EXISTS "trustee_approvals_insert_own" ON public.trustee_approvals;
CREATE POLICY "trustee_approvals_insert_own" ON public.trustee_approvals
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'trustee')
    AND trustee_user_id = auth.uid()
  );

-- audit_logs: Admin SELECT only
DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- security_events: Admin SELECT only
DROP POLICY IF EXISTS "security_events_admin_select" ON public.security_events;
CREATE POLICY "security_events_admin_select" ON public.security_events
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- server_nodes: Admin SELECT/UPDATE
DROP POLICY IF EXISTS "server_nodes_admin_select" ON public.server_nodes;
CREATE POLICY "server_nodes_admin_select" ON public.server_nodes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "server_nodes_admin_update" ON public.server_nodes;
CREATE POLICY "server_nodes_admin_update" ON public.server_nodes
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- 3. LEDGER INTEGRITY FUNCTIONS & TRIGGERS
-- Hash format: lower-hex SHA-256 of UTF-8 string: idx|ts_ms|pseudonym|ciphertext|prev_hash
-- ============================================================================
CREATE OR REPLACE FUNCTION public.compute_block_hash(
  p_idx integer,
  p_ts_ms bigint,
  p_pseudonym text,
  p_ciphertext text,
  p_prev_hash text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT encode(
    digest(
      convert_to(
        p_idx::text || '|' || p_ts_ms::text || '|' || p_pseudonym || '|' || p_ciphertext || '|' || p_prev_hash,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );
$$;

CREATE OR REPLACE FUNCTION public.append_ballot(
  p_election_id uuid,
  p_voter_id uuid,
  p_pseudonym text,
  p_ciphertext text
)
RETURNS TABLE (idx integer, hash text, ts_ms bigint, prev_hash text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_election public.elections%ROWTYPE;
  v_last_block public.ballot_blocks%ROWTYPE;
  v_has_last boolean := false;
  v_new_idx integer;
  v_ts_ms bigint;
  v_prev_hash text;
  v_new_hash text;
  v_existing_active boolean;
BEGIN
  -- Lock election row FOR UPDATE so concurrent casts cannot fork the chain
  SELECT * INTO v_election FROM public.elections WHERE id = p_election_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Election not found';
  END IF;

  IF v_election.status <> 'open' THEN
    RAISE EXCEPTION 'Election is not open';
  END IF;

  IF now() < v_election.starts_at OR now() > v_election.ends_at THEN
    RAISE EXCEPTION 'Election is outside active voting window';
  END IF;

  IF NOT v_election.allow_revote THEN
    SELECT EXISTS (
      SELECT 1 FROM public.ballot_blocks
      WHERE election_id = p_election_id AND pseudonym = p_pseudonym AND status = 'active'
    ) INTO v_existing_active;
    IF v_existing_active THEN
      RAISE EXCEPTION 'Re-voting is disabled for this election';
    END IF;
  END IF;

  SELECT * INTO v_last_block
  FROM public.ballot_blocks
  WHERE election_id = p_election_id
  ORDER BY ballot_blocks.idx DESC
  LIMIT 1;

  v_has_last := FOUND;
  IF NOT v_has_last THEN
    v_new_idx := 0;
    v_prev_hash := repeat('0', 64);
  ELSE
    v_new_idx := v_last_block.idx + 1;
    v_prev_hash := v_last_block.hash;
  END IF;

  v_ts_ms := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  v_new_hash := public.compute_block_hash(v_new_idx, v_ts_ms, p_pseudonym, p_ciphertext, v_prev_hash);

  -- Mark previous active block for this pseudonym as superseded
  UPDATE public.ballot_blocks
  SET status = 'superseded'
  WHERE election_id = p_election_id
    AND pseudonym = p_pseudonym
    AND status = 'active';

  INSERT INTO public.ballot_blocks (election_id, idx, ts_ms, pseudonym, ciphertext, prev_hash, hash, status)
  VALUES (p_election_id, v_new_idx, v_ts_ms, p_pseudonym, p_ciphertext, v_prev_hash, v_new_hash, 'active');

  IF p_voter_id IS NOT NULL THEN
    UPDATE public.voters
    SET has_voted = true,
        cast_count = cast_count + 1
    WHERE id = p_voter_id;
  END IF;

  RETURN QUERY SELECT v_new_idx, v_new_hash, v_ts_ms, v_prev_hash;
END;
$$;

-- Execute granted ONLY to service_role
REVOKE ALL ON FUNCTION public.append_ballot(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_ballot(uuid, uuid, text, text) TO service_role;

-- Trigger blocking DELETE and unauthorized UPDATE on ballot_blocks
CREATE OR REPLACE FUNCTION public.protect_ballot_blocks()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Deleting ballot blocks is forbidden';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF current_setting('app.allow_ledger_edit', true) = 'on' THEN
      RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.election_id IS DISTINCT FROM OLD.election_id
      OR NEW.idx IS DISTINCT FROM OLD.idx
      OR NEW.ts_ms IS DISTINCT FROM OLD.ts_ms
      OR NEW.pseudonym IS DISTINCT FROM OLD.pseudonym
      OR NEW.ciphertext IS DISTINCT FROM OLD.ciphertext
      OR NEW.prev_hash IS DISTINCT FROM OLD.prev_hash
      OR NEW.hash IS DISTINCT FROM OLD.hash THEN
      RAISE EXCEPTION 'Only status updates are permitted on ballot_blocks';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_ballot_blocks ON public.ballot_blocks;
CREATE TRIGGER trg_protect_ballot_blocks
  BEFORE UPDATE OR DELETE ON public.ballot_blocks
  FOR EACH ROW EXECUTE FUNCTION public.protect_ballot_blocks();

-- Admin-only demo tamper & restore functions
CREATE OR REPLACE FUNCTION public.demo_tamper_block(p_idx integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_demo boolean;
  v_block public.ballot_blocks%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT demo_mode INTO v_demo FROM public.app_settings WHERE id = 1;
  IF NOT COALESCE(v_demo, false) THEN
    RAISE EXCEPTION 'Demo tamper disabled when demo_mode is false';
  END IF;
  IF p_idx <= 0 THEN
    RAISE EXCEPTION 'Cannot tamper genesis block #0; pick idx >= 1';
  END IF;

  SELECT * INTO v_block FROM public.ballot_blocks WHERE idx = p_idx LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Block #% not found', p_idx;
  END IF;

  INSERT INTO public.tamper_backups (block_id, original_ciphertext)
  VALUES (v_block.id, v_block.ciphertext)
  ON CONFLICT (block_id) DO NOTHING;

  PERFORM set_config('app.allow_ledger_edit', 'on', true);
  UPDATE public.ballot_blocks
  SET ciphertext = 'TAMPERED_CIPHERTEXT_' || substr(md5(random()::text), 1, 16)
  WHERE id = v_block.id;
  PERFORM set_config('app.allow_ledger_edit', 'off', true);

  INSERT INTO public.audit_logs (election_id, actor_id, actor_role, event_type, details)
  VALUES (v_block.election_id, auth.uid(), 'admin', 'demo_tamper_block', jsonb_build_object('idx', p_idx));

  INSERT INTO public.security_events (election_id, type, severity, message, simulated)
  VALUES (v_block.election_id, 'ledger_tamper_test', 'high', 'Simulated tampering triggered on block #' || p_idx, true);

  RETURN jsonb_build_object('ok', true, 'tampered_idx', p_idx);
END;
$$;

CREATE OR REPLACE FUNCTION public.demo_restore_ledger()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_demo boolean;
  v_count integer := 0;
  v_election_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  SELECT demo_mode INTO v_demo FROM public.app_settings WHERE id = 1;
  IF NOT COALESCE(v_demo, false) THEN
    RAISE EXCEPTION 'Demo restore disabled when demo_mode is false';
  END IF;

  PERFORM set_config('app.allow_ledger_edit', 'on', true);
  UPDATE public.ballot_blocks b
  SET ciphertext = t.original_ciphertext
  FROM public.tamper_backups t
  WHERE b.id = t.block_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  PERFORM set_config('app.allow_ledger_edit', 'off', true);

  DELETE FROM public.tamper_backups;

  SELECT id INTO v_election_id FROM public.elections LIMIT 1;
  INSERT INTO public.audit_logs (election_id, actor_id, actor_role, event_type, details)
  VALUES (v_election_id, auth.uid(), 'admin', 'demo_restore_ledger', jsonb_build_object('restored_blocks', v_count));

  RETURN jsonb_build_object('ok', true, 'restored_blocks', v_count);
END;
$$;

-- ============================================================================
-- 4. AUDIT TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.audit_table_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_election_id uuid;
  v_details jsonb;
BEGIN
  IF TG_TABLE_NAME = 'elections' THEN
    v_election_id := COALESCE(NEW.id, OLD.id);
    v_details := jsonb_build_object(
      'op', TG_OP,
      'title', COALESCE(NEW.title, OLD.title),
      'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status::text ELSE NULL END,
      'new_status', CASE WHEN TG_OP <> 'DELETE' THEN NEW.status::text ELSE NULL END,
      'live_results', CASE WHEN TG_OP <> 'DELETE' THEN NEW.live_results ELSE NULL END,
      'allow_revote', CASE WHEN TG_OP <> 'DELETE' THEN NEW.allow_revote ELSE NULL END
    );
  ELSIF TG_TABLE_NAME = 'candidates' THEN
    v_election_id := COALESCE(NEW.election_id, OLD.election_id);
    v_details := jsonb_build_object(
      'op', TG_OP,
      'candidate_name', COALESCE(NEW.name, OLD.name)
    );
  ELSIF TG_TABLE_NAME = 'trustee_approvals' THEN
    v_election_id := NEW.election_id;
    v_details := jsonb_build_object(
      'op', TG_OP,
      'trustee_user_id', NEW.trustee_user_id
    );
  END IF;

  INSERT INTO public.audit_logs (election_id, actor_id, actor_role, event_type, details)
  VALUES (
    v_election_id,
    auth.uid(),
    CASE
      WHEN public.has_role(auth.uid(), 'admin') THEN 'admin'
      WHEN public.has_role(auth.uid(), 'trustee') THEN 'trustee'
      ELSE 'system'
    END,
    TG_TABLE_NAME || '_' || lower(TG_OP),
    v_details
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_elections ON public.elections;
CREATE TRIGGER trg_audit_elections
  AFTER INSERT OR UPDATE OR DELETE ON public.elections
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_changes();

DROP TRIGGER IF EXISTS trg_audit_candidates ON public.candidates;
CREATE TRIGGER trg_audit_candidates
  AFTER INSERT OR UPDATE OR DELETE ON public.candidates
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_changes();

DROP TRIGGER IF EXISTS trg_audit_trustee_approvals ON public.trustee_approvals;
CREATE TRIGGER trg_audit_trustee_approvals
  AFTER INSERT ON public.trustee_approvals
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_changes();

-- ============================================================================
-- 6. STORAGE BUCKET: candidate-photos
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('candidate-photos', 'candidate-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "candidate_photos_public_read" ON storage.objects;
CREATE POLICY "candidate_photos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'candidate-photos');

DROP POLICY IF EXISTS "candidate_photos_admin_upload" ON storage.objects;
CREATE POLICY "candidate_photos_admin_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'candidate-photos' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "candidate_photos_admin_delete" ON storage.objects;
CREATE POLICY "candidate_photos_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'candidate-photos' AND public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- 7. REALTIME
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.ballot_blocks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.security_events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.server_nodes;
