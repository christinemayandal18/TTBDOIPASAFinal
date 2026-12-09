import { supabase } from './supabase';

export interface ApplicantProfileInfo {
  name: string;
  email: string;
  college: string;
  department: string;
}

export interface ConsistentCaseDetails {
  description: string;
  inventorName: string;
  secondaryInventors?: string[];
  college: string;
  department: string;
  fundingAgency: string;
  contactEmail: string;
  dateDisclosed: string;
  publicDisclosureDate?: string;
  folderLink?: string;
}

/**
 * Fetches applicant profile fallbacks for a batch of applicant_id UUIDs so case
 * details remain identical across Applicant, Case Handler, and Admin/OIC portals.
 */
export async function fetchApplicantProfileMap(
  applicantIds: (string | null | undefined)[]
): Promise<Record<string, ApplicantProfileInfo>> {
  const uniqueIds = Array.from(new Set(applicantIds.filter((id): id is string => Boolean(id))));
  if (uniqueIds.length === 0) return {};

  try {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, first_name, last_name, email, college, department')
      .in('id', uniqueIds);

    const map: Record<string, ApplicantProfileInfo> = {};
    (data || []).forEach(p => {
      const name =
        (p.full_name || '').trim() ||
        `${p.first_name || ''} ${p.last_name || ''}`.trim() ||
        p.email?.split('@')[0] ||
        'UPLB Researcher';
      map[p.id] = {
        name,
        email: p.email || '',
        college: p.college || '',
        department: p.department || '',
      };
    });
    return map;
  } catch {
    return {};
  }
}

/**
 * Resolves canonical case details by combining ip_cases, disclosures.form_data,
 * and the applicant's profile so every role views the exact same metadata.
 */
export function resolveConsistentCaseDetails(
  caseRow: {
    title?: string;
    created_at?: string;
    folder_link?: string | null;
  },
  formData: Record<string, any> | undefined,
  applicantProfile?: ApplicantProfileInfo | null
): ConsistentCaseDetails {
  const fd = formData || {};
  const inventors = Array.isArray(fd.inventors) ? fd.inventors : [];
  const primaryFromForm = (fd.primaryInventor || inventors[0]?.name || '').trim();
  const secondary = inventors
    .slice(1)
    .map((inv: any) => (inv?.name || '').trim())
    .filter(Boolean);

  return {
    description: (fd.description || '').trim() || caseRow.title || '',
    inventorName: primaryFromForm || applicantProfile?.name || 'UPLB Researcher',
    secondaryInventors: secondary.length > 0 ? secondary : undefined,
    college: (fd.college || '').trim() || applicantProfile?.college || 'University of the Philippines Los Baños',
    department: (fd.department || '').trim() || applicantProfile?.department || 'TTBDO',
    fundingAgency: (fd.fundingSource || fd.fundingAgency || '').trim() || 'University Funds',
    contactEmail:
      (fd.contactEmail || inventors[0]?.email || '').trim() ||
      applicantProfile?.email ||
      '',
    dateDisclosed: caseRow.created_at
      ? caseRow.created_at.split('T')[0]
      : new Date().toISOString().split('T')[0],
    publicDisclosureDate: fd.publicDisclosureDate || undefined,
    folderLink: caseRow.folder_link || undefined,
  };
}

/** Persists a case's shared folder link to public.ip_cases for all roles. */
export async function persistCaseFolderLink(caseDbId: string, folderLink: string): Promise<void> {
  if (!caseDbId) return;
  try {
    await supabase
      .from('ip_cases')
      .update({ folder_link: folderLink.trim() || null, updated_at: new Date().toISOString() })
      .eq('id', caseDbId);
  } catch (err) {
    console.warn('Folder link sync notice:', err);
  }
}

/** Persists an updated deadline date to public.ip_cases for Admin and Case Handler sync. */
export async function persistCaseDeadline(caseDbId: string, dueDate: string): Promise<void> {
  if (!caseDbId) return;
  try {
    await supabase
      .from('ip_cases')
      .update({ due_date: dueDate || null, updated_at: new Date().toISOString() })
      .eq('id', caseDbId);
  } catch (err) {
    console.warn('Deadline sync notice:', err);
  }
}

