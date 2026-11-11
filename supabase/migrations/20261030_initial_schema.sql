-- =====================================================================
-- UPLB TTBDO IPASA - Initial Database Schema Migration
-- Project: yaukmveiivqczfjrbtyq
-- =====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. ENUMS
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('applicant', 'handler', 'admin');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active', 'pending', 'disabled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE ip_type AS ENUM ('Patent', 'Utility Model', 'Trademark', 'Copyright', 'Industrial Design');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE case_status AS ENUM (
    'Submitted', 'IP Audit', 'For Drafting', 'Endorsed to OC', 
    'Returned by OC', 'For Filing', 'Filed at IPOPHL', 'Completed'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE pas_status AS ENUM ('draft', 'pending_approval', 'approved');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE prosecution_type AS ENUM (
    'patent', 'patent-to-um', 'utility-model', 'trademark', 'copyright', 'industrial-design'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 3. PROFILES (Users linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT NOT NULL,
  contact_number TEXT,
  role user_role NOT NULL DEFAULT 'applicant',
  position TEXT,
  affiliation TEXT,
  college TEXT,
  department TEXT,
  id_photo_url TEXT,
  avatar_url TEXT,
  status account_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. APPLICATIONS (Core IP Cases)
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_code TEXT UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  ip_type ip_type NOT NULL,
  status case_status NOT NULL DEFAULT 'Submitted',
  funding_source TEXT,
  has_public_disclosure BOOLEAN DEFAULT FALSE,
  public_disclosure_date DATE,
  public_disclosure_desc TEXT,
  primary_applicant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_handler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  drive_folder_url TEXT,
  pre_protection_step INT NOT NULL DEFAULT 1,
  pre_protection_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  prosecution_step INT NOT NULL DEFAULT 0,
  prosecution_type prosecution_type,
  date_disclosed DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. INVENTORS & ROYALTY SHARING
CREATE TABLE IF NOT EXISTS public.application_inventors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  affiliation TEXT NOT NULL DEFAULT 'UPLB',
  college TEXT,
  department TEXT,
  position TEXT,
  contribution TEXT,
  royalty_share NUMERIC(5,2) NOT NULL CHECK (royalty_share >= 0 AND royalty_share <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. TIMELINE MILESTONES
CREATE TABLE IF NOT EXISTS public.application_milestones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  phase INT NOT NULL CHECK (phase IN (1, 2)),
  step_index INT NOT NULL,
  step_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'ongoing', 'accomplished', 'blocked')),
  started_date DATE,
  completed_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PRIOR ART SEARCH (PAS) REPORTS
CREATE TABLE IF NOT EXISTS public.pas_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL UNIQUE REFERENCES public.applications(id) ON DELETE CASCADE,
  status pas_status NOT NULL DEFAULT 'draft',
  university TEXT DEFAULT 'University of the Philippines Los Baños',
  researchers TEXT,
  abstract TEXT,
  keywords TEXT,
  ipc_classification JSONB DEFAULT '[]'::jsonb,
  novelty TEXT CHECK (novelty IN ('yes', 'no', 'not_set')),
  novelty_notes TEXT,
  inventiveness TEXT CHECK (inventiveness IN ('yes', 'no', 'not_set')),
  inventiveness_notes TEXT,
  industrial_applicability TEXT CHECK (industrial_applicability IN ('yes', 'no', 'not_set')),
  industrial_applicability_notes TEXT,
  recommendation TEXT,
  conducted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  conducted_date DATE,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. REMARKS & REVISION THREADS
CREATE TABLE IF NOT EXISTS public.application_remarks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  parent_remark_id UUID REFERENCES public.application_remarks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role user_role NOT NULL,
  text TEXT NOT NULL,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  attachment_name TEXT,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. CASE HANDLER ASSIGNMENT LOGS
CREATE TABLE IF NOT EXISTS public.handler_assignment_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  previous_handler_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  new_handler_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  transfer_reason TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. DEADLINES & STATUTORY EXTENSIONS
CREATE TABLE IF NOT EXISTS public.statutory_deadlines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  original_deadline DATE NOT NULL,
  extended_deadline DATE,
  days_extended INT DEFAULT 0,
  reason TEXT,
  is_met BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. OIC DELEGATIONS
CREATE TABLE IF NOT EXISTS public.oic_delegations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  handler_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delegated_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. DOCUMENTS & ATTACHMENTS
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  mime_type TEXT,
  storage_path TEXT NOT NULL,
  category TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. AUTH HOOK TRIGGER (Automatic Profile on Signup)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    first_name,
    middle_name,
    last_name,
    contact_number,
    role,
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
    COALESCE(NEW.raw_user_meta_data->>'first_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'middle_name',
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
    NEW.raw_user_meta_data->>'contact_number',
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'applicant'),
    NEW.raw_user_meta_data->>'position',
    NEW.raw_user_meta_data->>'affiliation',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'department',
    NEW.raw_user_meta_data->>'id_photo_url',
    CASE 
      WHEN NEW.raw_user_meta_data->>'role' = 'handler' THEN 'pending'::account_status 
      ELSE 'active'::account_status 
    END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 15. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_inventors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pas_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_remarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- Permissive development policies (authenticated users can read/write)
DO $$ BEGIN
  CREATE POLICY "Allow authenticated read on profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
  CREATE POLICY "Allow user update on own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
  CREATE POLICY "Allow authenticated access to applications" ON public.applications FOR ALL TO authenticated USING (true);
  CREATE POLICY "Allow authenticated access to inventors" ON public.application_inventors FOR ALL TO authenticated USING (true);
  CREATE POLICY "Allow authenticated access to milestones" ON public.application_milestones FOR ALL TO authenticated USING (true);
  CREATE POLICY "Allow authenticated access to pas_reports" ON public.pas_reports FOR ALL TO authenticated USING (true);
  CREATE POLICY "Allow authenticated access to remarks" ON public.application_remarks FOR ALL TO authenticated USING (true);
  CREATE POLICY "Allow authenticated access to notifications" ON public.notifications FOR ALL TO authenticated USING (auth.uid() = user_id);
  CREATE POLICY "Allow authenticated access to documents" ON public.documents FOR ALL TO authenticated USING (true);
EXCEPTION WHEN duplicate_object THEN null; END $$;

