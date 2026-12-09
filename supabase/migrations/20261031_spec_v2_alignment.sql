-- ==============================================================================
-- IPASA Technical Specification v2.0 & v2.1 Database Alignment Migration
-- Project: UPLB TTBDO IPASA
-- Target Database: xiykuairoejwvrkukfyv.supabase.co
-- ==============================================================================

-- 1. Profiles Table Alignment (Add base_role and full_name support)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'base_role') THEN
    ALTER TABLE public.profiles ADD COLUMN base_role TEXT DEFAULT 'applicant';
    UPDATE public.profiles SET base_role = role::text WHERE role IS NOT NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'full_name') THEN
    ALTER TABLE public.profiles ADD COLUMN full_name TEXT;
    UPDATE public.profiles SET full_name = TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, ''));
  END IF;
END $$;

-- 2. User Session State Table (for Dual-Role Mode Switching)
CREATE TABLE IF NOT EXISTS public.user_session_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active_role TEXT NOT NULL CHECK (active_role IN ('applicant', 'case_handler', 'admin')),
  last_switched_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_session_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own session state" ON public.user_session_state;
CREATE POLICY "Users can manage own session state"
  ON public.user_session_state
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Core IP Cases Table (Spec v2 exact mapping)
CREATE TABLE IF NOT EXISTS public.ip_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ttbdo_app_no TEXT UNIQUE NOT NULL,
  ipophl_app_no TEXT,
  title TEXT NOT NULL,
  ip_type TEXT NOT NULL CHECK (ip_type IN ('Invention', 'Patent', 'Utility Model', 'Industrial Design', 'Trademark', 'Copyright')),
  current_stage TEXT NOT NULL DEFAULT 'Pre-Protection',
  status TEXT NOT NULL DEFAULT 'Active',
  applicant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_handler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.ip_cases ENABLE ROW LEVEL SECURITY;

-- 4. Case Progress Table (Stage-specific milestone tracking)
CREATE TABLE IF NOT EXISTS public.case_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('Pre-Protection', 'Prosecution', 'Complete')),
  step_name TEXT NOT NULL,
  step_index INTEGER NOT NULL DEFAULT 1,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.case_progress ENABLE ROW LEVEL SECURITY;

-- 5. Disclosures Table (Form data JSONB for auto-form generation)
CREATE TABLE IF NOT EXISTS public.disclosures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  supporting_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_editable BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.disclosures ENABLE ROW LEVEL SECURITY;

-- 6. Align PAS Reports Table (Support case_id, handler_id, approved_by, content)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pas_reports' AND column_name = 'case_id') THEN
    ALTER TABLE public.pas_reports ADD COLUMN case_id UUID REFERENCES public.ip_cases(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pas_reports' AND column_name = 'handler_id') THEN
    ALTER TABLE public.pas_reports ADD COLUMN handler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pas_reports' AND column_name = 'approved_by') THEN
    ALTER TABLE public.pas_reports ADD COLUMN approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pas_reports' AND column_name = 'content') THEN
    ALTER TABLE public.pas_reports ADD COLUMN content JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- 7. Case Threads Table (Interactive chat with automated file tagging: thread#_case#_orig_filename)
CREATE TABLE IF NOT EXISTS public.case_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  file_url TEXT,
  file_tag TEXT, -- automated format: thread#_<threadId>_case#_<caseId>_<orig_filename>
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.case_threads ENABLE ROW LEVEL SECURITY;

-- 8. Deadline Extensions Table (Extension requests requiring Admin review)
CREATE TABLE IF NOT EXISTS public.deadline_extensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  new_due_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.deadline_extensions ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 9. Mode-Switching Security RPC Functions & Effective Role Resolution
-- ==============================================================================

-- 9.1 Helper: Check if user is currently an active OIC
CREATE OR REPLACE FUNCTION public.fn_is_active_oic(user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 
    FROM public.oic_delegations
    WHERE handler_id = user_uuid
      AND is_active = TRUE
      AND CURRENT_DATE >= start_date
      AND CURRENT_DATE <= end_date
  );
END;
$$;

-- 9.2 Helper: Get effective role dynamically (Admin override for active OICs)
CREATE OR REPLACE FUNCTION public.fn_get_effective_role(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_base_role TEXT;
  v_active_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  SELECT COALESCE(base_role, role::text) INTO v_base_role 
  FROM public.profiles 
  WHERE id = user_uuid;

  IF v_base_role IS NULL THEN
    RETURN 'applicant';
  END IF;

  -- True admins can switch between admin and case_handler
  SELECT active_role INTO v_active_role 
  FROM public.user_session_state 
  WHERE user_id = user_uuid;

  IF v_base_role = 'admin' THEN
    IF v_active_role = 'case_handler' THEN
      RETURN 'case_handler';
    END IF;
    RETURN 'admin';
  END IF;

  -- Case Handlers: check if currently active OIC
  IF v_base_role IN ('case_handler', 'handler') THEN
    v_is_oic := public.fn_is_active_oic(user_uuid);
    IF v_is_oic AND v_active_role = 'admin' THEN
      RETURN 'admin';
    END IF;
    RETURN 'case_handler';
  END IF;

  RETURN 'applicant';
END;
$$;

-- 9.3 RPC Function: set_active_role(new_role TEXT)
CREATE OR REPLACE FUNCTION public.set_active_role(new_role TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_base_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(base_role, role::text) INTO v_base_role 
  FROM public.profiles 
  WHERE id = v_uid;

  -- Validate permission to switch
  IF new_role = 'admin' THEN
    v_is_oic := public.fn_is_active_oic(v_uid);
    IF v_base_role != 'admin' AND NOT v_is_oic THEN
      RAISE EXCEPTION 'Unauthorized: User is neither an Admin nor an active OIC';
    END IF;
  ELSIF new_role = 'case_handler' THEN
    IF v_base_role != 'admin' AND v_base_role NOT IN ('case_handler', 'handler') THEN
      RAISE EXCEPTION 'Unauthorized: Cannot switch to case_handler mode';
    END IF;
  ELSIF new_role != 'applicant' THEN
    RAISE EXCEPTION 'Invalid role: %', new_role;
  END IF;

  -- Upsert session state
  INSERT INTO public.user_session_state (user_id, active_role, last_switched_at)
  VALUES (v_uid, new_role, NOW())
  ON CONFLICT (user_id) DO UPDATE 
    SET active_role = EXCLUDED.active_role,
        last_switched_at = NOW();

  RETURN jsonb_build_object(
    'success', TRUE,
    'user_id', v_uid,
    'active_role', new_role,
    'effective_role', public.fn_get_effective_role(v_uid)
  );
END;
$$;

-- ==============================================================================
-- 10. Row Level Security Policies (Enforced via fn_get_effective_role)
-- ==============================================================================

-- 10.1 IP Cases Policies
DROP POLICY IF EXISTS "Admins full access to ip_cases" ON public.ip_cases;
CREATE POLICY "Admins full access to ip_cases"
  ON public.ip_cases
  FOR ALL
  USING (public.fn_get_effective_role(auth.uid()) = 'admin');

DROP POLICY IF EXISTS "Handlers view assigned and open cases" ON public.ip_cases;
CREATE POLICY "Handlers view assigned and open cases"
  ON public.ip_cases
  FOR SELECT
  USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler' 
    AND (assigned_handler_id = auth.uid() OR assigned_handler_id IS NULL)
  );

DROP POLICY IF EXISTS "Handlers update assigned cases" ON public.ip_cases;
CREATE POLICY "Handlers update assigned cases"
  ON public.ip_cases
  FOR UPDATE
  USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler' 
    AND assigned_handler_id = auth.uid()
  );

DROP POLICY IF EXISTS "Applicants view own cases" ON public.ip_cases;
CREATE POLICY "Applicants view own cases"
  ON public.ip_cases
  FOR SELECT
  USING (applicant_id = auth.uid());

DROP POLICY IF EXISTS "Applicants create own cases" ON public.ip_cases;
CREATE POLICY "Applicants create own cases"
  ON public.ip_cases
  FOR INSERT
  WITH CHECK (applicant_id = auth.uid());

-- 10.2 PAS Reports Policies (Including explicit Applicant viewing of approved reports)
DROP POLICY IF EXISTS "Admins full access to pas_reports" ON public.pas_reports;
CREATE POLICY "Admins full access to pas_reports"
  ON public.pas_reports
  FOR ALL
  USING (public.fn_get_effective_role(auth.uid()) = 'admin');

DROP POLICY IF EXISTS "Handlers manage own pas_reports" ON public.pas_reports;
CREATE POLICY "Handlers manage own pas_reports"
  ON public.pas_reports
  FOR ALL
  USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND (handler_id = auth.uid() OR conducted_by = auth.uid())
  );

-- Applicants can view PAS report once approved by Admin / Handler
DROP POLICY IF EXISTS "Applicants view approved pas_reports" ON public.pas_reports;
CREATE POLICY "Applicants view approved pas_reports"
  ON public.pas_reports
  FOR SELECT
  USING (
    status::text = 'approved'
    AND (
      case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid())
      OR application_id IN (SELECT id FROM public.applications WHERE primary_applicant_id = auth.uid())
    )
  );

-- 10.3 Case Threads Policies
DROP POLICY IF EXISTS "Case participants can view case threads" ON public.case_threads;
CREATE POLICY "Case participants can view case threads"
  ON public.case_threads
  FOR SELECT
  USING (
    public.fn_get_effective_role(auth.uid()) = 'admin'
    OR sender_id = auth.uid()
    OR case_id IN (
      SELECT id FROM public.ip_cases 
      WHERE applicant_id = auth.uid() OR assigned_handler_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Case participants can post to case threads" ON public.case_threads;
CREATE POLICY "Case participants can post to case threads"
  ON public.case_threads
  FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.fn_get_effective_role(auth.uid()) = 'admin'
      OR case_id IN (
        SELECT id FROM public.ip_cases 
        WHERE applicant_id = auth.uid() OR assigned_handler_id = auth.uid()
      )
    )
  );

-- 10.4 Disclosures Policies
DROP POLICY IF EXISTS "Admins full access to disclosures" ON public.disclosures;
CREATE POLICY "Admins full access to disclosures"
  ON public.disclosures
  FOR ALL
  USING (public.fn_get_effective_role(auth.uid()) = 'admin');

DROP POLICY IF EXISTS "Handlers view disclosures of assigned cases" ON public.disclosures;
CREATE POLICY "Handlers view disclosures of assigned cases"
  ON public.disclosures
  FOR SELECT
  USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND case_id IN (SELECT id FROM public.ip_cases WHERE assigned_handler_id = auth.uid())
  );

DROP POLICY IF EXISTS "Applicants manage own disclosures before assignment" ON public.disclosures;
CREATE POLICY "Applicants manage own disclosures before assignment"
  ON public.disclosures
  FOR ALL
  USING (
    case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid())
  );
