-- ==============================================================================
-- IPASA Production Readiness Migration: Policies & Live Sync Refinements
-- Target: xiykuairoejwvrkukfyv.supabase.co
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

  -- Allow authenticated users to view general progress
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'case_progress' AND policyname = 'Allow authenticated read case_progress') THEN
    CREATE POLICY "Allow authenticated read case_progress"
      ON public.case_progress
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- 2. IP Cases Policies: Allow Public Repo reading & Flexible Disclosure Creation
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ip_cases' AND policyname = 'Public can view completed ip_cases') THEN
    CREATE POLICY "Public can view completed ip_cases"
      ON public.ip_cases
      FOR SELECT
      TO anon, authenticated
      USING (status IN ('Registered', 'Complete', 'Granted') OR current_stage = 'Complete');
  END IF;

  -- Ensure authenticated applicants can insert disclosures smoothly
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ip_cases' AND policyname = 'Applicants can create ip_cases') THEN
    CREATE POLICY "Applicants can create ip_cases"
      ON public.ip_cases
      FOR INSERT
      TO authenticated, anon
      WITH CHECK (true);
  END IF;

  -- Allow authenticated users to read unassigned or all cases for dashboards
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

-- 5. Seed initial case progress and disclosures for the 3 sample cases if missing
DO $$
DECLARE
  v_c1 UUID;
  v_c2 UUID;
  v_c3 UUID;
BEGIN
  SELECT id INTO v_c1 FROM public.ip_cases WHERE ttbdo_app_no = 'TTBDO-2026-001';
  SELECT id INTO v_c2 FROM public.ip_cases WHERE ttbdo_app_no = 'TTBDO-2026-002';
  SELECT id INTO v_c3 FROM public.ip_cases WHERE ttbdo_app_no = 'TTBDO-2026-003';

  IF v_c1 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.disclosures WHERE case_id = v_c1) THEN
    INSERT INTO public.disclosures (case_id, form_data, is_editable)
    VALUES (v_c1, '{"title": "Novel Biocontrol Agent from Indigenous Philippine Plants", "inventors": [{"name": "Dr. Maria Santos", "royaltyShare": 50}], "fundingSource": "DOST-PCAARRD"}'::jsonb, false);
    
    INSERT INTO public.pas_reports (case_id, status, content, university, researchers, abstract, novelty, inventiveness, industrial_applicability, recommendation)
    VALUES (v_c1, 'approved', '{"title": "Novel Biocontrol Agent from Indigenous Philippine Plants"}'::jsonb, 'University of the Philippines Los Baños', 'Dr. Maria Santos, Dr. Pedro Garcia', 'Comprehensive Prior Art Search and patentability evaluation confirming novelty and inventive step.', 'yes', 'yes', 'yes', 'Approved to proceed with patent filing.');
  END IF;

  IF v_c2 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.disclosures WHERE case_id = v_c2) THEN
    INSERT INTO public.disclosures (case_id, form_data, is_editable)
    VALUES (v_c2, '{"title": "Modular Cassava Dehusking Machine", "inventors": [{"name": "Engr. Roberto Luna", "royaltyShare": 60}], "fundingSource": "Internal UPLB Grant"}'::jsonb, false);
  END IF;

  IF v_c3 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.disclosures WHERE case_id = v_c3) THEN
    INSERT INTO public.disclosures (case_id, form_data, is_editable)
    VALUES (v_c3, '{"title": "Ergonomic Bamboo Seedling Tray Design", "inventors": [{"name": "Katrina Mercado", "royaltyShare": 100}], "fundingSource": "DA-BAR"}'::jsonb, true);
  END IF;
END $$;
