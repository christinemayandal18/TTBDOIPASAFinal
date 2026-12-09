-- ==============================================================================
-- IPASA Production Synchronization Migration
-- Ensures idempotent schema columns, OIC delegation RPCs, public metrics RPC,
-- and automatic profile provisioning across environments.
-- ==============================================================================

-- 1. Additional Columns for Folder Links & Audit Trail Support
ALTER TABLE public.ip_cases ADD COLUMN IF NOT EXISTS folder_link TEXT;
ALTER TABLE public.case_threads ADD COLUMN IF NOT EXISTS file_name TEXT;
ALTER TABLE public.case_threads ADD COLUMN IF NOT EXISTS file_size BIGINT;
ALTER TABLE public.case_threads ADD COLUMN IF NOT EXISTS is_audit_event BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Keep profiles.full_name automatically synchronized
CREATE OR REPLACE FUNCTION public.handle_profile_full_name()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.full_name := NULLIF(TRIM(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, '')), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profile_full_name ON public.profiles;
CREATE TRIGGER trg_profile_full_name
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_profile_full_name();

-- 3. OIC Delegation Management RPCs (Main Admin only)
CREATE OR REPLACE FUNCTION public.assign_oic_delegation(
  p_handler_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller_uid UUID := auth.uid();
  v_caller_base_role TEXT;
BEGIN
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(base_role, role::text) INTO v_caller_base_role
  FROM public.profiles
  WHERE id = v_caller_uid;

  IF v_caller_base_role != 'admin' THEN
    RAISE EXCEPTION 'Unauthorized: Only the Main Admin can assign OIC delegation';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'Invalid date range: end_date must be on or after start_date';
  END IF;

  UPDATE public.oic_delegations
  SET is_active = FALSE
  WHERE is_active = TRUE;

  INSERT INTO public.oic_delegations (
    handler_id,
    delegated_by,
    start_date,
    end_date,
    is_active,
    created_at
  ) VALUES (
    p_handler_id,
    v_caller_uid,
    p_start_date,
    p_end_date,
    TRUE,
    NOW()
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'handler_id', p_handler_id,
    'start_date', p_start_date,
    'end_date', p_end_date
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_oic_delegation(p_handler_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller_uid UUID := auth.uid();
  v_caller_base_role TEXT;
BEGIN
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(base_role, role::text) INTO v_caller_base_role
  FROM public.profiles
  WHERE id = v_caller_uid;

  IF v_caller_base_role != 'admin' THEN
    RAISE EXCEPTION 'Unauthorized: Only the Main Admin can revoke OIC delegation';
  END IF;

  UPDATE public.oic_delegations
  SET is_active = FALSE
  WHERE is_active = TRUE
    AND (p_handler_id IS NULL OR handler_id = p_handler_id);

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

-- 4. Public Operational Metrics RPC (used by Landing Page)
CREATE OR REPLACE FUNCTION public.get_public_operational_metrics()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_total INTEGER;
  v_ipophl INTEGER;
  v_completed INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_total FROM public.ip_cases;
  SELECT COUNT(*) INTO v_ipophl FROM public.ip_cases WHERE ipophl_app_no IS NOT NULL AND ipophl_app_no != '';
  SELECT COUNT(*) INTO v_completed FROM public.ip_cases WHERE current_stage IN ('Complete', 'Completed') OR status IN ('Granted', 'Registered');

  RETURN json_build_object(
    'cases_handled', COALESCE(v_total, 0),
    'filed_ipophl', COALESCE(v_ipophl, 0),
    'completed_registered', COALESCE(v_completed, 0)
  );
END;
$$;

-- 5. Updated Auth Signup Trigger (populates full_name and base_role consistently)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_role user_role;
  v_base_role TEXT;
  v_first TEXT;
  v_last TEXT;
BEGIN
  v_role := COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'applicant'::user_role);
  v_base_role := CASE
    WHEN v_role = 'admin' THEN 'admin'
    WHEN v_role = 'handler' THEN 'case_handler'
    ELSE 'applicant'
  END;
  v_first := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''), split_part(NEW.email, '@', 1));
  v_last := COALESCE(TRIM(NEW.raw_user_meta_data->>'last_name'), '');

  INSERT INTO public.profiles (
    id,
    email,
    first_name,
    middle_name,
    last_name,
    full_name,
    contact_number,
    role,
    base_role,
    position,
    affiliation,
    college,
    department,
    id_photo_url,
    status
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_first,
    NEW.raw_user_meta_data->>'middle_name',
    v_last,
    NULLIF(TRIM(v_first || ' ' || v_last), ''),
    NEW.raw_user_meta_data->>'contact_number',
    v_role,
    v_base_role,
    NEW.raw_user_meta_data->>'position',
    NEW.raw_user_meta_data->>'affiliation',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'department',
    NEW.raw_user_meta_data->>'id_photo_url',
    CASE
      WHEN v_role = 'handler' THEN 'pending'::account_status
      ELSE 'active'::account_status
    END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Ensure OIC Delegations RLS is enabled with safe policies
ALTER TABLE public.oic_delegations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "oic_delegations_select_policy" ON public.oic_delegations;
CREATE POLICY "oic_delegations_select_policy"
  ON public.oic_delegations
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "oic_delegations_modify_policy" ON public.oic_delegations;
CREATE POLICY "oic_delegations_modify_policy"
  ON public.oic_delegations
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND COALESCE(base_role, role::text) = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND COALESCE(base_role, role::text) = 'admin'
    )
  );
