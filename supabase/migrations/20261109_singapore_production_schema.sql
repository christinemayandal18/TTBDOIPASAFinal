-- ==============================================================================
-- IPASA Clean Production Schema (Consolidated for Singapore ap-southeast-1)
-- Target Region: Southeast Asia (Singapore) - ap-southeast-1
-- Zero Mock Data - Production Ready
-- ==============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('applicant', 'handler', 'admin');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active', 'pending', 'disabled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE pas_status AS ENUM ('draft', 'pending_approval', 'approved');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 3. Profiles Table (Constituent & Staff directory linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  middle_name TEXT,
  last_name TEXT NOT NULL DEFAULT '',
  full_name TEXT,
  base_role TEXT NOT NULL DEFAULT 'applicant',
  role user_role NOT NULL DEFAULT 'applicant',
  position TEXT,
  affiliation TEXT,
  college TEXT,
  department TEXT,
  id_photo_url TEXT,
  avatar_url TEXT,
  status account_status NOT NULL DEFAULT 'active',
  is_oic BOOLEAN NOT NULL DEFAULT FALSE,
  oic_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Auto-sync full_name
CREATE OR REPLACE FUNCTION public.handle_profile_full_name()
RETURNS TRIGGER AS $$
BEGIN
  NEW.full_name := TRIM(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profile_full_name ON public.profiles;
CREATE TRIGGER trg_profile_full_name
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.handle_profile_full_name();

-- 4. User Session State Table (Role switching between Admin Mode & Case Handler Mode)
CREATE TABLE IF NOT EXISTS public.user_session_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active_role TEXT NOT NULL CHECK (active_role IN ('applicant', 'case_handler', 'admin')),
  last_switched_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_session_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own session state"
  ON public.user_session_state
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Core IP Cases Table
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
  folder_link TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.ip_cases ENABLE ROW LEVEL SECURITY;

-- 6. Case Progress Table (Detailed lifecycle milestones)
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

-- 7. Disclosures Table (Form data JSONB for auto-form generation & submissions)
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

-- 8. PAS Reports Table (Prior Art Search & Patentability assessments)
CREATE TABLE IF NOT EXISTS public.pas_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  application_id UUID,
  status pas_status NOT NULL DEFAULT 'draft',
  content JSONB DEFAULT '{}'::jsonb,
  university TEXT DEFAULT 'University of the Philippines Los Baños',
  researchers TEXT,
  abstract TEXT,
  novelty TEXT,
  novelty_notes TEXT,
  inventiveness TEXT,
  inventiveness_notes TEXT,
  industrial_applicability TEXT,
  industrial_applicability_notes TEXT,
  recommendation TEXT,
  conducted_by TEXT,
  conducted_date DATE,
  reviewed_by TEXT,
  reviewed_date DATE,
  handler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.pas_reports ENABLE ROW LEVEL SECURITY;

-- 9. Case Threads Table (Interactive discussion, applicant requests, audit logs)
CREATE TABLE IF NOT EXISTS public.case_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  file_url TEXT,
  file_name TEXT,
  file_size BIGINT,
  is_audit_event BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.case_threads ENABLE ROW LEVEL SECURITY;

-- 10. Deadline Extensions Table (Extension requests with Admin review)
CREATE TABLE IF NOT EXISTS public.deadline_extensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_deadline DATE NOT NULL,
  requested_deadline DATE NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.deadline_extensions ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- 11. Helper Functions & Role-Based Security RPCs
-- ==============================================================================

-- 11.1 Check if user is currently an active OIC
CREATE OR REPLACE FUNCTION public.fn_is_active_oic(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND is_oic = TRUE
      AND (oic_expires_at IS NULL OR oic_expires_at > NOW())
  );
$$;

-- 11.2 Get dynamic effective role based on session and OIC status
CREATE OR REPLACE FUNCTION public.fn_get_effective_role(p_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_base_role TEXT;
  v_active_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 'anon';
  END IF;

  SELECT COALESCE(base_role, role::text) INTO v_base_role
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_base_role IS NULL THEN
    RETURN 'applicant';
  END IF;

  v_is_oic := public.fn_is_active_oic(p_user_id);

  SELECT active_role INTO v_active_role
  FROM public.user_session_state
  WHERE user_id = p_user_id;

  IF v_active_role IS NOT NULL THEN
    IF v_active_role = 'admin' AND (v_base_role = 'admin' OR v_is_oic) THEN
      RETURN 'admin';
    ELSIF v_active_role = 'case_handler' AND (v_base_role IN ('admin', 'case_handler', 'handler') OR v_is_oic) THEN
      RETURN 'case_handler';
    ELSIF v_active_role = 'applicant' THEN
      RETURN 'applicant';
    END IF;
  END IF;

  IF v_base_role = 'admin' OR v_is_oic THEN
    RETURN 'admin';
  ELSIF v_base_role IN ('case_handler', 'handler') THEN
    RETURN 'case_handler';
  ELSE
    RETURN 'applicant';
  END IF;
END;
$$;

-- 11.3 RPC: set_active_role for admin/handler switching
CREATE OR REPLACE FUNCTION public.set_active_role(new_role TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_base_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated request';
  END IF;

  SELECT COALESCE(base_role, role::text) INTO v_base_role
  FROM public.profiles
  WHERE id = v_uid;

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

-- 11.4 Public live operational metrics RPC for Landing Page
CREATE OR REPLACE FUNCTION public.get_public_operational_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_handled INT;
  v_filed INT;
  v_completed INT;
BEGIN
  SELECT COUNT(*) INTO v_handled FROM public.ip_cases;
  SELECT COUNT(*) INTO v_filed FROM public.ip_cases WHERE current_stage IN ('Prosecution', 'Complete');
  SELECT COUNT(*) INTO v_completed FROM public.ip_cases WHERE status IN ('Registered', 'Complete', 'Granted') OR current_stage = 'Complete';

  RETURN jsonb_build_object(
    'cases_handled', COALESCE(v_handled, 0),
    'filed_ipophl', COALESCE(v_filed, 0),
    'completed_registered', COALESCE(v_completed, 0)
  );
END;
$$;

-- ==============================================================================
-- 12. Row Level Security Policies
-- ==============================================================================

-- 12.1 Profiles Policies
CREATE POLICY "Public profiles can be viewed by authenticated users"
  ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can edit own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Admins full access to profiles"
  ON public.profiles FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

-- 12.2 IP Cases Policies
CREATE POLICY "Admins full access to ip_cases"
  ON public.ip_cases FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

CREATE POLICY "Handlers view assigned and open ip_cases"
  ON public.ip_cases FOR SELECT USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND (assigned_handler_id = auth.uid() OR assigned_handler_id IS NULL)
  );

CREATE POLICY "Handlers update assigned ip_cases"
  ON public.ip_cases FOR UPDATE USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND assigned_handler_id = auth.uid()
  );

CREATE POLICY "Applicants view own ip_cases"
  ON public.ip_cases FOR SELECT USING (applicant_id = auth.uid());

CREATE POLICY "Applicants insert own ip_cases"
  ON public.ip_cases FOR INSERT WITH CHECK (applicant_id = auth.uid());

CREATE POLICY "Public can view completed ip_cases"
  ON public.ip_cases FOR SELECT TO anon, authenticated
  USING (status IN ('Registered', 'Complete', 'Granted') OR current_stage = 'Complete');

-- 12.3 Case Progress Policies
CREATE POLICY "Admins full access to case_progress"
  ON public.case_progress FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

CREATE POLICY "Handlers manage case_progress"
  ON public.case_progress FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'case_handler');

CREATE POLICY "Applicants view case_progress"
  ON public.case_progress FOR SELECT USING (
    case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid())
  );

-- 12.4 Disclosures Policies
CREATE POLICY "Admins full access to disclosures"
  ON public.disclosures FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

CREATE POLICY "Handlers view disclosures of assigned cases"
  ON public.disclosures FOR SELECT USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND case_id IN (SELECT id FROM public.ip_cases WHERE assigned_handler_id = auth.uid())
  );

CREATE POLICY "Applicants manage own disclosures"
  ON public.disclosures FOR ALL USING (
    case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid())
  );

-- 12.5 PAS Reports Policies
CREATE POLICY "Admins full access to pas_reports"
  ON public.pas_reports FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

CREATE POLICY "Handlers manage own pas_reports"
  ON public.pas_reports FOR ALL USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND (handler_id = auth.uid() OR conducted_by = auth.uid()::text)
  );

CREATE POLICY "Applicants view approved pas_reports"
  ON public.pas_reports FOR SELECT USING (
    status = 'approved'
    AND case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid())
  );

-- 12.6 Case Threads Policies
CREATE POLICY "Participants view case threads"
  ON public.case_threads FOR SELECT USING (
    public.fn_get_effective_role(auth.uid()) = 'admin'
    OR sender_id = auth.uid()
    OR case_id IN (
      SELECT id FROM public.ip_cases 
      WHERE applicant_id = auth.uid() OR assigned_handler_id = auth.uid()
    )
  );

CREATE POLICY "Participants insert case threads"
  ON public.case_threads FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.fn_get_effective_role(auth.uid()) = 'admin'
      OR case_id IN (
        SELECT id FROM public.ip_cases 
        WHERE applicant_id = auth.uid() OR assigned_handler_id = auth.uid()
      )
    )
  );

-- 12.7 Deadline Extensions Policies
CREATE POLICY "Admins manage deadline extensions"
  ON public.deadline_extensions FOR ALL USING (public.fn_get_effective_role(auth.uid()) = 'admin');

CREATE POLICY "Handlers manage own deadline extensions"
  ON public.deadline_extensions FOR ALL USING (
    public.fn_get_effective_role(auth.uid()) = 'case_handler'
    AND requested_by = auth.uid()
  );

-- ==============================================================================
-- 13. Auth User Auto-Provisioning Trigger
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role user_role := 'applicant';
  v_base_role TEXT := 'applicant';
BEGIN
  IF NEW.email = 'admin.director@up.edu.ph' OR NEW.raw_user_meta_data->>'role' = 'admin' THEN
    v_role := 'admin';
    v_base_role := 'admin';
  ELSIF NEW.email LIKE '%handler%' OR NEW.raw_user_meta_data->>'role' = 'handler' THEN
    v_role := 'handler';
    v_base_role := 'case_handler';
  END IF;

  INSERT INTO public.profiles (
    id,
    email,
    first_name,
    last_name,
    base_role,
    role,
    position,
    status
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
    v_base_role,
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'position', CASE WHEN v_role = 'admin' THEN 'Director' WHEN v_role = 'handler' THEN 'Case Handler' ELSE 'Applicant' END),
    'active'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = NOW();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

