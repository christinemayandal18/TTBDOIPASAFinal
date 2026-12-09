-- ==============================================================================
-- IPASA Case Communications Migration
-- Adds threaded response tracking on public.case_threads and strict RBAC
-- internal staff comments on public.case_remarks (hidden from applicants).
-- ==============================================================================

-- 1. Extend public.case_threads for Applicant <-> Case Handler response threads
ALTER TABLE public.case_threads
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.case_threads(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS sender_role TEXT NOT NULL DEFAULT 'handler',
  ADD COLUMN IF NOT EXISTS sender_name TEXT,
  ADD COLUMN IF NOT EXISTS thread_status TEXT NOT NULL DEFAULT 'pending';

DO $$ BEGIN
  ALTER TABLE public.case_threads
    ADD CONSTRAINT chk_case_threads_sender_role CHECK (sender_role IN ('applicant', 'handler', 'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.case_threads
    ADD CONSTRAINT chk_case_threads_status CHECK (thread_status IN ('pending', 'active', 'closed'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_case_threads_case_id ON public.case_threads (case_id);
CREATE INDEX IF NOT EXISTS idx_case_threads_parent_id ON public.case_threads (parent_id);
CREATE INDEX IF NOT EXISTS idx_case_threads_sender_id ON public.case_threads (sender_id);

ALTER TABLE public.case_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Case participants can view case threads" ON public.case_threads;
CREATE POLICY "Case participants can view case threads"
  ON public.case_threads
  FOR SELECT
  TO authenticated
  USING (
    public.fn_get_effective_role((select auth.uid())) = 'admin'
    OR sender_id = (select auth.uid())
    OR case_id IN (
      SELECT id FROM public.ip_cases
      WHERE applicant_id = (select auth.uid()) OR assigned_handler_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Case participants can post to case threads" ON public.case_threads;
DROP POLICY IF EXISTS "Authenticated insert case_threads" ON public.case_threads;
CREATE POLICY "Case participants can post to case threads"
  ON public.case_threads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND (
      public.fn_get_effective_role((select auth.uid())) = 'admin'
      OR case_id IN (
        SELECT id FROM public.ip_cases
        WHERE applicant_id = (select auth.uid()) OR assigned_handler_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Case participants can update case threads" ON public.case_threads;
CREATE POLICY "Case participants can update case threads"
  ON public.case_threads
  FOR UPDATE
  TO authenticated
  USING (
    public.fn_get_effective_role((select auth.uid())) = 'admin'
    OR case_id IN (
      SELECT id FROM public.ip_cases
      WHERE applicant_id = (select auth.uid()) OR assigned_handler_id = (select auth.uid())
    )
  )
  WITH CHECK (
    public.fn_get_effective_role((select auth.uid())) = 'admin'
    OR case_id IN (
      SELECT id FROM public.ip_cases
      WHERE applicant_id = (select auth.uid()) OR assigned_handler_id = (select auth.uid())
    )
  );

-- 2. Internal Remarks / Comments Table (Admin & OIC <-> Case Handler ONLY)
CREATE TABLE IF NOT EXISTS public.case_remarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.ip_cases(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.case_remarks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL CHECK (author_role IN ('admin', 'handler')),
  text TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  attachment_name TEXT,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_remarks_case_id ON public.case_remarks (case_id);
CREATE INDEX IF NOT EXISTS idx_case_remarks_parent_id ON public.case_remarks (parent_id);
CREATE INDEX IF NOT EXISTS idx_case_remarks_author_id ON public.case_remarks (author_id);

ALTER TABLE public.case_remarks ENABLE ROW LEVEL SECURITY;

-- Strict RBAC: Only Admin/OIC and the case's assigned Case Handler may access internal remarks.
-- Applicants intentionally have NO SELECT, INSERT, or UPDATE policy on public.case_remarks.
DROP POLICY IF EXISTS "Admins full access to case_remarks" ON public.case_remarks;
CREATE POLICY "Admins full access to case_remarks"
  ON public.case_remarks
  FOR ALL
  TO authenticated
  USING (public.fn_get_effective_role((select auth.uid())) = 'admin')
  WITH CHECK (public.fn_get_effective_role((select auth.uid())) = 'admin');

DROP POLICY IF EXISTS "Handlers access assigned case_remarks" ON public.case_remarks;
CREATE POLICY "Handlers access assigned case_remarks"
  ON public.case_remarks
  FOR ALL
  TO authenticated
  USING (
    public.fn_get_effective_role((select auth.uid())) = 'case_handler'
    AND case_id IN (
      SELECT id FROM public.ip_cases WHERE assigned_handler_id = (select auth.uid())
    )
  )
  WITH CHECK (
    public.fn_get_effective_role((select auth.uid())) = 'case_handler'
    AND case_id IN (
      SELECT id FROM public.ip_cases WHERE assigned_handler_id = (select auth.uid())
    )
  );

