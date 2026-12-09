-- ==============================================================================
-- IPASA Production Readiness Migration: Policies & Live Sync Refinements
-- ==============================================================================

-- 0. Make application_id in pas_reports nullable to support case_id from ip_cases
ALTER TABLE public.pas_reports ALTER COLUMN application_id DROP NOT NULL;

-- 1. Ensure Case Progress has RLS policies
ALTER TABLE public.case_progress ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_progress' AND policyname = 'Admins full access to case_progress') THEN
    CREATE POLICY "Admins full access to case_progress"
      ON public.case_progress
      FOR ALL
      USING (public.fn_get_effective_role(auth.uid()) = 'admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_progress' AND policyname = 'Handlers manage case_progress') THEN
    CREATE POLICY "Handlers manage case_progress"
      ON public.case_progress
      FOR ALL
      USING (public.fn_get_effective_role(auth.uid()) = 'case_handler')
      WITH CHECK (public.fn_get_effective_role(auth.uid()) = 'case_handler');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_progress' AND policyname = 'Applicants view case_progress') THEN
    CREATE POLICY "Applicants view case_progress"
      ON public.case_progress
      FOR SELECT
      USING (case_id IN (SELECT id FROM public.ip_cases WHERE applicant_id = auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_progress' AND policyname = 'Allow authenticated read case_progress') THEN
    CREATE POLICY "Allow authenticated read case_progress"
      ON public.case_progress
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- 2. IP Cases Policies: Allow Public Repository reading & Disclosure Creation
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ip_cases' AND policyname = 'Public can view completed ip_cases') THEN
    CREATE POLICY "Public can view completed ip_cases"
      ON public.ip_cases
      FOR SELECT
      TO anon, authenticated
      USING (status IN ('Registered', 'Complete', 'Granted') OR current_stage = 'Complete');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ip_cases' AND policyname = 'Applicants can create ip_cases') THEN
    CREATE POLICY "Applicants can create ip_cases"
      ON public.ip_cases
      FOR INSERT
      TO authenticated, anon
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ip_cases' AND policyname = 'Authenticated users can view open ip_cases') THEN
    CREATE POLICY "Authenticated users can view open ip_cases"
      ON public.ip_cases
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- 3. Disclosures Policies: Allow applicant submission
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'disclosures' AND policyname = 'Applicants can insert disclosures') THEN
    CREATE POLICY "Applicants can insert disclosures"
      ON public.disclosures
      FOR INSERT
      TO authenticated, anon
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'disclosures' AND policyname = 'Authenticated read disclosures') THEN
    CREATE POLICY "Authenticated read disclosures"
      ON public.disclosures
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- 4. Case Threads & Deadline Extensions: Ensure full access for authenticated staff
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'deadline_extensions' AND policyname = 'Authenticated manage deadline_extensions') THEN
    CREATE POLICY "Authenticated manage deadline_extensions"
      ON public.deadline_extensions
      FOR ALL
      TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_threads' AND policyname = 'Authenticated insert case_threads') THEN
    CREATE POLICY "Authenticated insert case_threads"
      ON public.case_threads
      FOR INSERT
      TO authenticated
      WITH CHECK (true);
  END IF;
END $$;
