# IPASA SYSTEM TECHNICAL FEATURE SPECIFICATION (v2.1)
**Functional Architecture, Figma UI Component Mapping, Dual-Role Mode Switching, Applicant PAS Access & Supabase Blueprint**
*Technology Transfer and Business Development Office (TTBDO) — University of the Philippines Los Baños (UPLB)*

---

## 1. System Purpose & Architecture Overview
The Intellectual Property Application and Tracking System (**IPASA**) is an institutional platform engineered for the Technology Transfer and Business Development Office (TTBDO) at UPLB. IPASA digitizes IP workflows from online disclosure submission and automated application form population to prior art analysis, prosecution tracking, and public registry indexing.

### ■ System Integration Architecture
This technical specification maps Figma user interface components directly to backend Supabase database tables, Row Level Security (RLS) policies, and dynamic UI mode-switching state logic.

```mermaid
flowchart TD
    subgraph Public ["Public & Visitor Portal"]
        P1["Live Operational Metrics"]
        P2["Searchable IP Repository"]
        P3["Assistance & Support Hub"]
    end

    subgraph Auth ["Authentication & Gated Access"]
        A1["@up.edu.ph University Gated Email"]
        A2["Mandatory OTP Verification"]
        A3["Admin Activation Gate (Handlers)"]
    end

    subgraph ModeSwitch ["Mode-Switching Engine"]
        M1["fn_is_active_oic()"]
        M2["fn_get_effective_role()"]
        M3["set_active_role(role)"]
        M4["user_session_state"]
    end

    subgraph Portals ["Role-Based Workspaces"]
        AP["Applicant Portal"]
        CH["Case Handler Workspace"]
        AD["Admin Control Center"]
    end

    Public --> Auth
    Auth --> ModeSwitch
    ModeSwitch --> AP
    ModeSwitch --> CH
    ModeSwitch --> AD
```

---

## 2. Public & Visitor Portal
The public portal provides accessible information and operational metrics for guest visitors without requiring user authentication.

### 2.1 Home Tab & Operational Metrics
Displays live operational counters:
1. **Total Cases Handled** (All IP types since inception)
2. **Cases Filed with IPOPHL** (Patent, UM, Trademark, Copyright, Industrial Design)
3. **Completed / Registered IP Assets**

Metrics update automatically as case statuses transition in handler and admin workflows, alongside historical data pre-dating the system.

### 2.2 Public Intellectual Property Repository
A searchable and filterable directory of all completed and registered UPLB IP applications. Each card displays:
- IPOPHL Case / Registration Number
- IP Type Badge (Patent, Utility Model, Trademark, Copyright, Industrial Design)
- Year Completed / Registered
- IP Title & Short Description
- Primary & Co-Inventors / Authors
- Institute / Department Affiliation

Completed cases in the prosecution workflow sync to the public repository automatically.

### 2.3 Assistance & Support Hub
- Categorized FAQ directory with search and expandable accordion items
- Program Overview ("About Us" and TTBDO mission)
- Step-by-step Video Tutorials / User Guides
- Interactive "Contact Us" inquiry form with instant staff routing

---

## 3. Authentication & Role-Based Access Control

### 3.1 Registration & Authentication Protocol
- Supports Email / Password authentication and official Google OAuth single sign-on (`hd=up.edu.ph`).
- Account creation mandates **One-Time Passcode (OTP)** verification to validate university credentials before activating sessions.

### 3.2 Applicant Registration Rules
- **Strict Domain Gating:** Restricted strictly to official university email addresses (`@up.edu.ph`). Non-UP domains are blocked at input validation and RLS.
- **Captured Profile Attributes:** First Name, Middle Initial, Last Name, Email, Contact Number, Profile Avatar, Affiliation (*Faculty, Researcher, Graduate Student, Undergraduate Student, REPS, Administrative Staff, Other*), and College / Department.

### 3.3 Case Handler Registration Rules
- Requires official university email address (`@up.edu.ph`).
- Mandatory position selection (*Case Handler, Senior Case Handler, IP Officer, Legal Officer, Other*).
- **Administrative Activation Gate:** Account status defaults to `pending` upon registration. Handlers cannot log into the workspace until explicitly approved and activated by an Administrator.

---

## 4. Applicant Portal & Smart Auto-Form Generator

### 4.1 Applicant Dashboard
Features metric highlights (Active Applications, Completed IP, Action Required), onboarding tutorial toggle, quick triggers for New Disclosure and My Applications, and real-time notification alerts.

### 4.2 Dynamic Form Auto-Population Engine
Eliminates manual form downloading and duplicate data entry.
- Dynamic fields populate according to the selected IP Type:
  - **Invention / Patent & Utility Model:** Technical Field, Prior Art/Background, Novelty & Inventive Step, Industrial Applicability, Commercial Potential, Funding Source, Public Disclosure Details, Co-Inventors with Royalty Shares.
  - **Trademark:** Mark Name, Class/Description of Goods & Services, Date of First Use, Specimen Upload.
  - **Copyright:** Title, Classification (Literary, Artistic, Software), Date of Creation, Authorship Details.
  - **Industrial Design:** Title, Novelty Claims, Orthographic Drawings.
- **Instant Official Document Generation:** Automatically generates prefilled official documents for preview, print, and download:
  - *Invention Disclosure Form (IDF)*
  - *Deed of Assignment (Patent / Utility Model)*
  - *Inventor Royalty Sharing Agreement*

### 4.3 My Applications Lifecycle Tracker
- **Dual-Phase Progress Visualization:**
  - **Phase 1 (Pre-Protection / Internal TTBDO):** Submitted → Case Handler Assigned → Prior Art Search Done → Draft Completed → Endorsed to OC → Formally Filed.
  - **Phase 2 (IPOPHL Prosecution):** Filing Accorded → Formality Exam → Publication → Substantive Exam → Notice of Allowance → Certificate Issued / Annuities.
- **One-Time Edit Window:** Disclosures can be edited once by the applicant prior to case handler assignment; permanently locked once assigned.
- **Interactive Response Threads & Automated File Tagging:** Bi-directional chat between applicant and assigned handler. Attached files are automatically prefixed and stored with structured metadata:
  $$\text{file\_tag} = \texttt{thread\#\_<threadId>\_case\#\_<caseId>\_<orig\_filename>}$$

### 4.4 Applicant Access to Prior Art Search (PAS) Reports (NEW in v2.1)
- Once the Prior Art Search (PAS) report is conducted by the case handler and approved by the Administrator (or when the application advances past the PAS milestone into Drafting/Prosecution), the **"View PAS Report"** action button automatically unlocks on the applicant's application card.
- Applicants can review the complete evaluation modal:
  - Executive summary and IPC classification codes.
  - Evaluated criteria: Novelty, Inventive Step, Industrial Applicability.
  - Evaluator notes and formal recommendation.
  - Official certification signatures (Conducted by & Approved by timestamps).
  - One-click HTML / PDF formatted report download.

---

## 5. Case Handler Workspace & OIC Mode-Switching Protocol

### 5.1 Handler Dashboard & Workspaces
- Personal operational metrics (My Active Cases, Overdue Steps, Upcoming Statutory Deadlines).
- Interactive deadline calendar with color-coded status pills.
- Stage-specific workspaces: *Pre-Protection, Prosecution, Completed Cases, All Cases*.

### 5.2 Prior Art Search (PAS) Approval Gate
- For Patent and Utility Model applications, the Case Handler compiles the structured PAS report (Search strings, Patent databases queried, Comparative citation matrix, IPC codes, Patentability findings).
- The handler may save drafts or submit the report for supervisory Admin Approval.
- **Strict Milestone Gate:** The Pre-Protection progress step cannot be marked "Complete" until the Administrator reviews and grants formal approval (`status = 'approved'`).

### 5.3 Prosecution Stage Dual-Identifier Management (NEW in v2.1)
- **Internal TTBDO Application Number:** Immutable read-only identifier (e.g., `TTBDO-2026-001`) assigned upon disclosure submission.
- **Official IPOPHL Application Number:** Editable input field (e.g., `1-2024-500112`) where handlers record the formal application number once accorded by IPOPHL.
- Milestone tracking across formal examination, publications, office actions, and allowance.

### 5.4 Assigned OIC (Temporary Admin) Mode-Switching Protocol
- When an active Case Handler is designated as an Officer-in-Charge (OIC) or Temporary Administrator with specific start and end timestamps, a high-contrast **"Switch to Admin Mode"** button renders in the navigation header.
- Activating the switch executes `supabase.rpc('set_active_role', { new_role: 'admin' })`, dynamically updating the session context and granting administrative authorization scopes without requiring re-authentication.

---

## 6. Admin Control Center & Administrator Mode-Switching Protocol

### 6.1 Master Administration Dashboard & Workload Queue
- Global oversight across all university cases, handler workloads, and statutory deadlines.
- **Workload-Aware Case Assignment:** Unassigned queue displaying active case loads and IP specializations per handler with capacity bars (Green: 1–4, Amber: 5–6, Red: ≥7 max capacity).
- Supervisory approval queues for pending Prior Art Search reports and deadline extension requests.
- Visual analytics charts:
  - **Donut Chart:** Applications breakdown by IP Type (Patent, UM, Trademark, Copyright, Industrial Design).
  - **Bar Chart:** Monthly disclosure and filing trends.

### 6.2 Handler & OIC Delegation Management
- Admins review and approve new case handler account registrations, disable/re-enable accounts.
- **Designate OIC Modal:** Admins assign temporary administrative authority to any active case handler with explicit `start_date` and `end_date` timestamps, recorded in `oic_delegations`.

### 6.3 Administrator Dual-View (Admin <-> Handler) Mode Switch
- Header toggle permitting Admins to switch between Admin Control Center and Case Handler Workspace to directly manage cases assigned to themselves.
- Calls `supabase.rpc('set_active_role', { new_role: 'case_handler' })`, adjusting interface layouts and dashboard filters while retaining administrative access privileges.

---

## 7. Supabase Database Schema & Security Blueprint

### 7.1 Database Tables & Constraints

| Table Name | Primary Columns & Data Types | Constraints & Security Role |
| :--- | :--- | :--- |
| `profiles` | `id` (uuid, FK auth.users), `email`, `first_name`, `last_name`, `full_name` (text), `base_role` (`applicant`, `case_handler`, `admin`), `position`, `affiliation`, `department`, `status` (`pending`, `active`, `disabled`) | Primary user profile table. `base_role` defines default permissions. |
| `user_session_state` | `user_id` (uuid, PK FK auth.users), `active_role` (`applicant`, `case_handler`, `admin`), `last_switched_at` (timestamptz) | Stores active UI mode for OIC and Admin dual-role toggling. |
| `oic_delegations` | `id` (uuid, PK), `handler_id` (FK profiles), `delegated_by` (FK profiles), `start_date` (date), `end_date` (date), `is_active` (boolean) | Tracks OIC delegations. Evaluated dynamically by `fn_is_active_oic()`. |
| `ip_cases` | `id` (uuid, PK), `ttbdo_app_no` (text, UNIQUE), `ipophl_app_no` (text), `title` (text), `ip_type` (text), `current_stage` (text), `status` (text), `applicant_id` (FK profiles), `assigned_handler_id` (FK profiles), `due_date` (date) | Core IP tracking table containing both internal and IPOPHL identifiers. |
| `case_progress` | `id` (uuid, PK), `case_id` (FK ip_cases), `stage` (text), `step_name` (text), `step_index` (int), `is_completed` (boolean), `completed_at` (timestamptz), `updated_by` (FK profiles) | Stage milestone progression. Handler write restricted; validated by gates. |
| `disclosures` | `id` (uuid, PK), `case_id` (FK ip_cases), `form_data` (jsonb), `supporting_docs` (jsonb), `is_editable` (boolean) | Disclosure form responses for auto-generating official legal documents. |
| `pas_reports` | `id` (uuid, PK), `case_id` (FK ip_cases), `handler_id` (FK profiles), `content` (jsonb), `status` (`draft`, `pending_approval`, `approved`), `approved_by` (FK profiles), `conducted_by`, `reviewed_by` | Prior Art Search reports requiring Admin approval to unlock next milestone. |
| `case_threads` | `id` (uuid, PK), `case_id` (FK ip_cases), `sender_id` (FK profiles), `message` (text), `file_url` (text), `file_tag` (text), `created_at` (timestamptz) | Communication thread with automated file tagging format. |
| `deadline_extensions` | `id` (uuid, PK), `case_id` (FK ip_cases), `requested_by` (FK profiles), `new_due_date` (date), `reason` (text), `status` (`pending`, `approved`, `rejected`), `reviewed_by` (FK profiles) | Extension requests submitted by handlers requiring administrative review. |

### 7.2 Stored Functions & RPC Procedures

```sql
-- 1. Evaluates whether a user has an active OIC delegation for CURRENT_DATE
CREATE OR REPLACE FUNCTION public.fn_is_active_oic(user_uuid UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.oic_delegations
    WHERE handler_id = user_uuid
      AND is_active = TRUE
      AND CURRENT_DATE >= start_date
      AND CURRENT_DATE <= end_date
  );
END;
$$;

-- 2. Dynamically resolves effective role taking active OIC delegation into account
CREATE OR REPLACE FUNCTION public.fn_get_effective_role(user_uuid UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_base_role TEXT;
  v_active_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  SELECT COALESCE(base_role, role::text) INTO v_base_role FROM public.profiles WHERE id = user_uuid;
  IF v_base_role IS NULL THEN RETURN 'applicant'; END IF;

  SELECT active_role INTO v_active_role FROM public.user_session_state WHERE user_id = user_uuid;

  IF v_base_role = 'admin' THEN
    IF v_active_role = 'case_handler' THEN RETURN 'case_handler'; END IF;
    RETURN 'admin';
  END IF;

  IF v_base_role IN ('case_handler', 'handler') THEN
    v_is_oic := public.fn_is_active_oic(user_uuid);
    IF v_is_oic AND v_active_role = 'admin' THEN RETURN 'admin'; END IF;
    RETURN 'case_handler';
  END IF;

  RETURN 'applicant';
END;
$$;

-- 3. Secure session role switcher called by frontend navigation toggles
CREATE OR REPLACE FUNCTION public.set_active_role(new_role TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_base_role TEXT;
  v_is_oic BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT COALESCE(base_role, role::text) INTO v_base_role FROM public.profiles WHERE id = v_uid;

  IF new_role = 'admin' THEN
    v_is_oic := public.fn_is_active_oic(v_uid);
    IF v_base_role != 'admin' AND NOT v_is_oic THEN
      RAISE EXCEPTION 'Unauthorized: User is neither an Admin nor an active OIC';
    END IF;
  ELSIF new_role = 'case_handler' THEN
    IF v_base_role != 'admin' AND v_base_role NOT IN ('case_handler', 'handler') THEN
      RAISE EXCEPTION 'Unauthorized: Cannot switch to case_handler mode';
    END IF;
  END IF;

  INSERT INTO public.user_session_state (user_id, active_role, last_switched_at)
  VALUES (v_uid, new_role, NOW())
  ON CONFLICT (user_id) DO UPDATE 
    SET active_role = EXCLUDED.active_role, last_switched_at = NOW();

  RETURN jsonb_build_object('success', TRUE, 'active_role', new_role, 'effective_role', public.fn_get_effective_role(v_uid));
END;
$$;
```

### 7.3 Row Level Security Policy Enforcement
- **Applicant PAS Report Viewing Policy:**
  ```sql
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
  ```
- **Handler & Admin Enforcement:** All write and update operations on `ip_cases`, `case_progress`, `pas_reports`, and `deadline_extensions` reference `fn_get_effective_role(auth.uid())` to guarantee that temporary OIC authority and administrator switches are enforced directly at the database engine level.

---

## 8. Summary of Revisions in v2.1
1. **Applicant PAS Report Viewing Authorization:** Explicitly specified and implemented UI trigger and database policy permitting applicants to inspect and download approved Prior Art Search reports once the milestone is verified.
2. **Dual-Identifier Prosecution Architecture:** Differentiated between the immutable internal `ttbdo_app_no` and the editable official `ipophl_app_no`.
3. **Session State RPC Integration:** Replaced local-only browser switches with atomic PostgreSQL RPC procedures (`set_active_role`) and active OIC calendar validation (`fn_is_active_oic`).
4. **Automated Attachment Metadata Tagging:** Documented the standard `thread#_<threadId>_case#_<caseId>_<orig_filename>` naming convention for auditability.

