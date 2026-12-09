/**
 * Unified Stage Definitions & Milestone Metadata for IPASA
 * Defines exact stage maps for Pre-Protection and Prosecution across all IP types.
 */

export type IPType = 'Patent' | 'Utility Model' | 'Trademark' | 'Copyright' | 'Industrial Design';
export type ProsType = 'patent' | 'patent-to-um' | 'utility-model' | 'trademark' | 'copyright' | 'industrial-design';

export type WorkflowStatus =
  | 'Done'
  | 'In Progress'
  | 'Pending'
  | 'Returned'
  | 'Blocked'
  | 'Requires Applicant Response';

export interface PreProtectionStepDef {
  id: number;
  positive: string;
  negative: string;
  warning?: boolean;
}

export interface ProsecutionStepDef {
  id: number;
  label: string;
  summaryBucket: 0 | 1 | 2 | 3; // 0: Filed, 1: Under Examination, 2: Allowance / Publication, 3: Certificate Issued
  conditional?: boolean;
  branch?: 'stem' | 'patent-only' | 'conversion-um';
}

export interface MilestoneMetadata {
  stepId: string | number;
  label: string;
  phase: 'pre-protection' | 'prosecution';
  status: WorkflowStatus;
  startedDate?: string;
  completedDate?: string;
  expectedDate?: string;
  notes?: string;
  internalRemarks?: string;
  updatedBy?: string;
  updatedAt?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  conditional?: boolean;
}

// ── 5.1 Pre-Protection Stage Maps ──────────────────────────────────────────

export const PRE_PROTECTION_MAPS: Record<IPType, PreProtectionStepDef[]> = {
  Patent: [
    { id: 1, positive: 'Submitted', negative: 'Incomplete' },
    { id: 2, positive: 'Case Handler Assigned', negative: 'For Assignment' },
    { id: 3, positive: 'Prior Art Search Done', negative: 'Under Evaluation' },
    { id: 4, positive: 'Draft Done', negative: 'For Drafting' },
    { id: 5, positive: 'Endorsed to OC', negative: 'For Endorsement' },
    { id: 6, positive: 'Filed for Patent', negative: 'For Filing' },
  ],
  'Utility Model': [
    { id: 1, positive: 'Submitted', negative: 'Incomplete' },
    { id: 2, positive: 'Case Handler Assigned', negative: 'For Assignment' },
    { id: 3, positive: 'Prior Art Search Done', negative: 'Under Evaluation' },
    { id: 4, positive: 'Draft Done', negative: 'For Drafting' },
    { id: 5, positive: 'Endorsed to OC', negative: 'For Endorsement' },
    { id: 6, positive: 'Filed for Utility Model', negative: 'For Filing' },
  ],
  'Industrial Design': [
    { id: 1, positive: 'Submitted', negative: 'Incomplete' },
    { id: 2, positive: 'Case Handler Assigned', negative: 'For Assignment' },
    { id: 3, positive: 'Prior Art Search Done', negative: 'Under Evaluation' },
    { id: 4, positive: 'Draft Done', negative: 'For Drafting' },
    { id: 5, positive: 'Endorsed to OC', negative: 'For Endorsement' },
    { id: 6, positive: 'Filed for Industrial Design', negative: 'For Filing' },
  ],
  Copyright: [
    { id: 1, positive: 'Submitted', negative: 'Incomplete' },
    { id: 2, positive: 'Case Handler Assigned', negative: 'For Assignment' },
    { id: 3, positive: 'Endorsed to OC', negative: 'Under Review' },
    { id: 4, positive: 'Filed for Copyright', negative: 'For Filing' },
  ],
  Trademark: [
    { id: 1, positive: 'Submitted', negative: 'Incomplete' },
    { id: 2, positive: 'Case Handler Assigned', negative: 'For Assignment' },
    { id: 3, positive: 'Endorsed to OC', negative: 'Under Review' },
    { id: 4, positive: 'Filed for Trademark', negative: 'For Filing' },
  ],
};

// ── 5.2 Prosecution Stage Maps ─────────────────────────────────────────────

export const PROSECUTION_SUMMARY_BUCKETS = [
  'Filed',
  'Under Examination',
  'Allowance / Publication',
  'Certificate Issued',
] as const;

export const PROSECUTION_MAPS: Record<ProsType, ProsecutionStepDef[]> = {
  patent: [
    { id: 1, label: 'Filing of Patent Application', summaryBucket: 0 },
    { id: 2, label: 'Acknowledgement and Filing Date', summaryBucket: 0 },
    { id: 3, label: 'Formality Examination Report', summaryBucket: 1 },
    { id: 4, label: 'Subsequent Formality Examination Report', summaryBucket: 1, conditional: true },
    { id: 5, label: 'First Publication', summaryBucket: 1 },
    { id: 6, label: 'Request for Substantive Examination', summaryBucket: 1 },
    { id: 7, label: 'Substantive Examination Report', summaryBucket: 1 },
    { id: 8, label: 'Subsequent Substantive Examination Report', summaryBucket: 1, conditional: true },
    { id: 9, label: 'Notice of Allowance', summaryBucket: 2 },
    { id: 10, label: 'Completion of Final Requirements', summaryBucket: 2 },
    { id: 11, label: 'Second Publication', summaryBucket: 2 },
    { id: 12, label: 'Issuance of Letters Patent', summaryBucket: 3 },
    { id: 13, label: 'Payment of Annuities', summaryBucket: 3 },
  ],
  'patent-to-um': [
    { id: 1, label: 'Filing of Patent Application', summaryBucket: 0, branch: 'stem' },
    { id: 2, label: 'Acknowledgement and Filing Date', summaryBucket: 0, branch: 'stem' },
    { id: 3, label: 'Formality Examination Report', summaryBucket: 1, branch: 'stem' },
    { id: 4, label: 'Subsequent Formality Examination Report', summaryBucket: 1, conditional: true, branch: 'stem' },
    { id: 5, label: 'First Publication', summaryBucket: 1, branch: 'stem' },
    { id: 6, label: 'Request for Substantive Examination', summaryBucket: 1, branch: 'stem' },
    { id: 7, label: 'Substantive Examination Report', summaryBucket: 1, branch: 'stem' },
    { id: 8, label: 'Subsequent Substantive Examination Report', summaryBucket: 1, conditional: true, branch: 'stem' },
    { id: 9, label: 'Notice of Final Refusal', summaryBucket: 1, branch: 'stem' },
    // Conversion Branch
    { id: 10, label: 'Request to Convert to Utility Model', summaryBucket: 1, branch: 'conversion-um' },
    { id: 11, label: 'Order to Grant Request', summaryBucket: 1, branch: 'conversion-um' },
    { id: 12, label: 'Utility Model Formality Examination Report', summaryBucket: 1, branch: 'conversion-um' },
    { id: 13, label: 'Subsequent Formality Examination Report', summaryBucket: 1, conditional: true, branch: 'conversion-um' },
    { id: 14, label: 'Notice of Publication', summaryBucket: 2, branch: 'conversion-um' },
    { id: 15, label: 'Issuance of Certificate', summaryBucket: 3, branch: 'conversion-um' },
  ],
  'utility-model': [
    { id: 1, label: 'Filing of Utility Model Application', summaryBucket: 0 },
    { id: 2, label: 'Acknowledgement and Filing Date', summaryBucket: 0 },
    { id: 3, label: 'Formality Examination Report', summaryBucket: 1 },
    { id: 4, label: 'Subsequent Formality Examination Report', summaryBucket: 1, conditional: true },
    { id: 5, label: 'Notice of Publication', summaryBucket: 2 },
    { id: 6, label: 'Issuance of Certificate', summaryBucket: 3 },
  ],
  trademark: [
    { id: 1, label: 'Filing of Trademark Application', summaryBucket: 0 },
    { id: 2, label: 'Acknowledgement and Filing Date', summaryBucket: 0 },
    { id: 3, label: 'Registrability Report', summaryBucket: 1 },
    { id: 4, label: 'Subsequent Action', summaryBucket: 1, conditional: true },
    { id: 5, label: 'Notice of Allowance', summaryBucket: 2 },
    { id: 6, label: 'Issuance of Certificate', summaryBucket: 3 },
  ],
  copyright: [
    { id: 1, label: 'Filing of Copyright Application', summaryBucket: 0 },
    { id: 2, label: 'Claim Stub Issued', summaryBucket: 1 },
    { id: 3, label: 'Issuance of Certificate', summaryBucket: 3 },
  ],
  'industrial-design': [
    { id: 1, label: 'Filing of Industrial Design Application', summaryBucket: 0 },
    { id: 2, label: 'Acknowledgement and Filing Date', summaryBucket: 0 },
    { id: 3, label: 'Registrability Report', summaryBucket: 1 },
    { id: 4, label: 'Subsequent Action', summaryBucket: 1, conditional: true },
    { id: 5, label: 'Notice of Allowance', summaryBucket: 2 },
    { id: 6, label: 'Issuance of Certificate', summaryBucket: 3 },
  ],
};

// ── Helpers ───────────────────────────────────────────────────────────────

export function getProsType(ipType: string, isConvertedToUm = false): ProsType {
  const norm = (ipType || '').toLowerCase();
  if (norm.includes('model') && isConvertedToUm) return 'patent-to-um';
  if (norm.includes('model')) return 'utility-model';
  if (norm.includes('trademark')) return 'trademark';
  if (norm.includes('copyright')) return 'copyright';
  if (norm.includes('industrial') || norm.includes('design')) return 'industrial-design';
  return isConvertedToUm ? 'patent-to-um' : 'patent';
}

/**
 * Calculates elapsed time between two dates in days or months
 */
export function getElapsedDuration(startDate?: string, endDate?: string): string | null {
  if (!startDate || !endDate) return null;
  const s = new Date(startDate).getTime();
  const e = new Date(endDate).getTime();
  if (isNaN(s) || isNaN(e) || e < s) return null;

  const diffDays = Math.round((e - s) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Same day';
  if (diffDays < 30) return `+${diffDays}d`;
  const diffMonths = Math.round(diffDays / 30);
  return `+${diffMonths} mo${diffMonths > 1 ? 's' : ''}`;
}

