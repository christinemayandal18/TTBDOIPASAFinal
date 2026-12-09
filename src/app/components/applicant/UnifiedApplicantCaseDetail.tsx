import { useState } from 'react';
import {
  Check, AlertTriangle, Clock, Lock, ChevronDown, ChevronUp,
  FileText, Calendar, Send, User, Mail, Building, MapPin,
  ExternalLink, Info, CornerDownRight, ShieldCheck, ArrowRight
} from 'lucide-react';
import {
  IPType, ProsType, WorkflowStatus, MilestoneMetadata,
  PRE_PROTECTION_MAPS, PROSECUTION_MAPS, PROSECUTION_SUMMARY_BUCKETS,
  getProsType, getElapsedDuration
} from '../../lib/stageDefinitions';

export interface CaseDetailApp {
  id: string;
  title: string;
  description?: string;
  ipType: IPType;
  stage: 'pre-protection' | 'prosecution';
  applicationNo?: string;
  ttbdoAppNo?: string;
  submittedDate: string;
  filedDate?: string;
  publicDisclosureDate?: string;
  college?: string;
  department?: string;
  fundingAgency?: string;
  contactEmail?: string;
  primaryInventor?: string;
  secondaryInventors?: string[];
  handler?: string;
  handlerEmail?: string;
  handlerRole?: string;
  currentStep?: number; // Pre-protection 1-indexed or 0-indexed
  blocked?: boolean;
  blockedReason?: string;
  currentProsStage?: number; // Prosecution step index
  prosStatus?: string;
  isConvertedToUm?: boolean;
  milestones?: Record<string | number, Partial<MilestoneMetadata>>;
}

interface UnifiedApplicantCaseDetailProps {
  app: CaseDetailApp;
  onOpenPAS?: () => void;
  onOpenFolder?: () => void;
  onPreviewForms?: () => void;
  onOpenThreads?: () => void;
  onEdit?: () => void;
  isPasApproved?: boolean;
  isEditable?: boolean;
}

export function UnifiedApplicantCaseDetail({
  app,
  onOpenPAS,
  onOpenFolder,
  onPreviewForms,
  onOpenThreads,
  onEdit,
  isPasApproved = false,
  isEditable = false,
}: UnifiedApplicantCaseDetailProps) {
  const isFiled = app.stage === 'prosecution' || Boolean(app.applicationNo) || (app.currentStep ?? 0) >= 6;
  const [activeTab, setActiveTab] = useState<'pre-protection' | 'prosecution'>(() => isFiled ? 'prosecution' : 'pre-protection');
  const [showFullTimeline, setShowFullTimeline] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<MilestoneMetadata | null>(null);

  // Pre-Protection step definitions
  const preSteps = PRE_PROTECTION_MAPS[app.ipType] || PRE_PROTECTION_MAPS['Patent'];
  const curPreStep = app.currentStep ?? 1;
  const isPreBlocked = app.blocked ?? false;

  // Prosecution step definitions
  const prosType: ProsType = getProsType(app.ipType, app.isConvertedToUm);
  const prosSteps = PROSECUTION_MAPS[prosType] || PROSECUTION_MAPS['patent'];
  const curProsStep = app.currentProsStage ?? 0;

  // Negative state detection (FR-05)
  const isReturnedByOC = isPreBlocked || (curPreStep === preSteps.length && isPreBlocked);
  const isRequiresResponse = Boolean(app.blocked && app.blockedReason?.toLowerCase().includes('response'));

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden transition-all">
      {/* ── Top Header with Case Identifier & IP Badges ── */}
      <div className="bg-gradient-to-r from-[#fdf0f3] to-white px-6 py-5 border-b border-gray-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              {app.applicationNo && (
                <span className="font-mono text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-0.5 rounded border border-gray-200">
                  IPOPHL: {app.applicationNo}
                </span>
              )}
              {app.ttbdoAppNo && (
                <span className="font-mono text-xs font-semibold text-[#8d1436] bg-[#fdf0f3] px-2 py-0.5 rounded border border-[#e8b0b0]">
                  {app.ttbdoAppNo}
                </span>
              )}
              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-blue-100 text-blue-800">
                {app.ipType}
              </span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                app.stage === 'prosecution' ? 'bg-blue-600 text-white' : 'bg-[#8d1436] text-white'
              }`}>
                {app.stage === 'prosecution' ? 'In Prosecution' : 'Pre-Protection Stage'}
              </span>

              {/* FR-05 Attention Indicator Badges */}
              {isReturnedByOC && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <AlertTriangle className="w-3 h-3 text-amber-600 flex-shrink-0" />
                  Returned by OC
                </span>
              )}
              {isRequiresResponse && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold bg-orange-100 text-orange-800 border border-orange-300">
                  <Clock className="w-3 h-3 text-orange-600 flex-shrink-0" />
                  Requires Applicant Response
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-gray-900 leading-snug">{app.title}</h2>
            {app.description && (
              <p className="text-xs text-gray-600 mt-1 line-clamp-2 max-w-3xl">{app.description}</p>
            )}
          </div>

          {/* Submission Timestamp */}
          <div className="text-right flex-shrink-0 text-xs text-gray-400">
            <span className="flex items-center gap-1 justify-end">
              <Calendar className="w-3.5 h-3.5" />
              Disclosed {formatDate(app.submittedDate)}
            </span>
          </div>
        </div>
      </div>

      {/* ── FR-06: Case Handler Attribution Card ── */}
      <div className="px-6 py-4 bg-gray-50/70 border-b border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {app.handler ? (
            <>
              <div className="w-9 h-9 rounded-full bg-[#8d1436] text-white flex items-center justify-center text-xs font-bold shadow-sm flex-shrink-0">
                {app.handler.split(' ').map(n => n[0]).slice(0, 2).join('')}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-gray-900">{app.handler}</p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600">
                    {app.handlerRole || 'Senior Case Handler'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-gray-500 mt-0.5 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Mail className="w-3 h-3 text-gray-400" />
                    {app.handlerEmail || 'ttbdo@up.edu.ph'}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-gray-400" />
                    TTBDO Office, 2/F CTTE Building, UPLB
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-amber-800">Awaiting Assignment</p>
                <p className="text-[11px] text-gray-500">Your disclosure is in the intake queue. A Case Handler will be designated soon.</p>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          {onOpenFolder && (
            <button onClick={onOpenFolder} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1.5 shadow-2xs">
              <FileText className="w-3.5 h-3.5 text-gray-500" />
              View Folder
            </button>
          )}
          {onPreviewForms && (
            <button onClick={onPreviewForms} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1.5 shadow-2xs">
              <FileText className="w-3.5 h-3.5 text-[#8d1436]" />
              Preview Forms
            </button>
          )}
          {onOpenPAS && (
            <button
              onClick={onOpenPAS}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 shadow-2xs transition-colors ${
                isPasApproved ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {isPasApproved ? 'Approved PAS' : 'PAS Status'}
            </button>
          )}
          {onOpenThreads && (
            <button onClick={onOpenThreads} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 flex items-center gap-1.5 shadow-2xs">
              <Send className="w-3.5 h-3.5 text-blue-600" />
              Response Threads
            </button>
          )}
          {isEditable && onEdit && (
            <button onClick={onEdit} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#8d1436] text-white hover:bg-[#7a1130] flex items-center gap-1.5 shadow-2xs">
              Edit Application
            </button>
          )}
        </div>
      </div>

      {/* ── FR-01: Two-Phase Tab Header (Pre-Protection vs IPOPHL Prosecution) ── */}
      <div className="border-b border-gray-200 bg-white px-6 pt-3 flex items-center gap-4">
        <button
          onClick={() => setActiveTab('pre-protection')}
          className={`pb-3 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
            activeTab === 'pre-protection'
              ? 'border-[#8d1436] text-[#8d1436]'
              : 'border-transparent text-gray-500 hover:text-gray-800'
          }`}
        >
          <span>Phase 1: Pre-Protection (Internal TTBDO)</span>
          <span className="w-2 h-2 rounded-full bg-[#8d1436]" />
        </button>

        {/* Prosecution Tab: Enabled if Filed, otherwise Disabled with Explanation */}
        <div className="relative group">
          <button
            onClick={() => isFiled && setActiveTab('prosecution')}
            disabled={!isFiled}
            className={`pb-3 text-xs font-bold transition-all border-b-2 flex items-center gap-2 ${
              !isFiled
                ? 'border-transparent text-gray-400 cursor-not-allowed opacity-75'
                : activeTab === 'prosecution'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <span>Phase 2: IPOPHL Prosecution</span>
            {!isFiled && <Lock className="w-3.5 h-3.5 text-gray-400" />}
            {isFiled && <span className="w-2 h-2 rounded-full bg-blue-600" />}
          </button>

          {!isFiled && (
            <div className="absolute left-0 bottom-full mb-1 hidden group-hover:block z-30 bg-gray-900 text-white text-[11px] px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
              Prosecution begins after IPOPHL filing is confirmed.
            </div>
          )}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="p-6">
        {/* ========================================================================= */}
        {/* PHASE 1: PRE-PROTECTION TAB                                               */}
        {/* ========================================================================= */}
        {activeTab === 'pre-protection' && (
          <div>
            {/* Warning / setback notice if Returned by OC (FR-05) */}
            {isReturnedByOC && (
              <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs">
                  <h4 className="font-bold text-amber-900">Returned by Office of the Chancellor (OC)</h4>
                  <p className="text-amber-700 mt-0.5">
                    This filing was returned during administrative endorsement. The designated Case Handler is revising the documentation to meet OC compliance.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                Pre-Protection Lifecycle Stepper
              </h3>
              <span className="text-[11px] text-gray-400 italic">
                Click any milestone to view notes &amp; metadata
              </span>
            </div>

            {/* Stepper container (Horizontal on large screens, scrollable on mobile) */}
            <div className="overflow-x-auto pb-4">
              <div className="flex items-start min-w-[620px]">
                {preSteps.map((step, idx) => {
                  const isAccomplished = idx < curPreStep;
                  const isCurrent = idx === curPreStep;
                  const isStepBlocked = isCurrent && isPreBlocked;
                  const isWarning = step.warning && isStepBlocked;
                  const isLast = idx === preSteps.length - 1;

                  const statusLabel: WorkflowStatus = isAccomplished
                    ? 'Done'
                    : isStepBlocked
                    ? 'Returned'
                    : isCurrent
                    ? 'In Progress'
                    : 'Pending';

                  const stepNodeLabel = isAccomplished
                    ? step.positive
                    : isStepBlocked
                    ? step.negative
                    : isCurrent
                    ? step.positive
                    : step.positive;

                  const meta = app.milestones?.[step.id] || {};

                  return (
                    <div key={step.id} className="flex-1 flex flex-col items-center relative group">
                      {/* Connecting Line */}
                      <div className="flex items-center w-full">
                        {idx > 0 && (
                          <div className={`h-0.5 flex-1 transition-colors ${
                            idx <= curPreStep ? 'bg-[#8d1436]' : 'bg-gray-200'
                          }`} />
                        )}

                        {/* Interactive Node Button */}
                        <button
                          type="button"
                          onClick={() => setSelectedMilestone({
                            stepId: step.id,
                            label: step.positive,
                            phase: 'pre-protection',
                            status: statusLabel,
                            startedDate: meta.startedDate || (isCurrent ? app.submittedDate : undefined),
                            completedDate: meta.completedDate || (isAccomplished ? app.submittedDate : undefined),
                            expectedDate: meta.expectedDate,
                            notes: meta.notes || (isWarning ? 'Filing documentation undergoing revision following OC advisory.' : undefined),
                            updatedBy: meta.updatedBy || app.handler || 'TTBDO Administrative Gate',
                            updatedAt: meta.updatedAt || app.submittedDate,
                          })}
                          className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#8d1436] ${
                            isAccomplished
                              ? 'bg-[#8d1436] text-white shadow-sm'
                              : isWarning
                              ? 'bg-amber-100 text-amber-700 border-2 border-amber-400 ring-4 ring-amber-100'
                              : isCurrent
                              ? 'bg-white border-2 border-[#8d1436] text-[#8d1436] ring-4 ring-[#8d1436]/20'
                              : 'bg-white border-2 border-gray-200 text-gray-300'
                          }`}
                        >
                          {isAccomplished ? (
                            <Check className="w-5 h-5 stroke-[2.5]" />
                          ) : isWarning ? (
                            <AlertTriangle className="w-5 h-5" />
                          ) : isCurrent ? (
                            <div className="w-3 h-3 rounded-full bg-[#8d1436] animate-pulse" />
                          ) : (
                            <span className="text-xs font-bold text-gray-400">{step.id}</span>
                          )}
                        </button>

                        {!isLast && (
                          <div className={`h-0.5 flex-1 transition-colors ${
                            idx < curPreStep ? 'bg-[#8d1436]' : 'bg-gray-200'
                          }`} />
                        )}
                      </div>

                      {/* Step Labels & Operational Dates */}
                      <div className="mt-2 text-center max-w-[100px]">
                        <p className={`text-[11px] font-semibold leading-tight ${
                          isAccomplished
                            ? 'text-gray-900'
                            : isWarning
                            ? 'text-amber-800'
                            : isCurrent
                            ? 'text-[#8d1436]'
                            : 'text-gray-400'
                        }`}>
                          {stepNodeLabel}
                        </p>

                        {/* FR-03: Operational Date Display */}
                        {isAccomplished && (
                          <span className="text-[10px] text-gray-400 block mt-0.5">
                            Completed {formatDate(meta.completedDate || app.submittedDate)}
                          </span>
                        )}
                        {isCurrent && !isAccomplished && (
                          <span className="text-[10px] text-[#8d1436] font-semibold block mt-0.5">
                            Started {formatDate(meta.startedDate || app.submittedDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PHASE 2: IPOPHL PROSECUTION TAB                                           */}
        {/* ========================================================================= */}
        {activeTab === 'prosecution' && (
          <div>
            {/* ── Layer 1: Horizontal Stepper matching Pre-Protection design ── */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  IPOPHL Prosecution Progress
                </h3>
                <span className="text-[11px] text-gray-400 italic">
                  Click any milestone to view notes &amp; metadata
                </span>
              </div>

              {(() => {
                const isAllComplete =
                  curProsStep >= prosSteps.length ||
                  app.prosStatus === 'Granted' ||
                  app.prosStatus === 'Registered' ||
                  app.prosStatus === 'Complete';
                const currentProsDef = prosSteps[Math.min(curProsStep, Math.max(prosSteps.length - 1, 0))];
                const activeBucketIdx = isAllComplete
                  ? PROSECUTION_SUMMARY_BUCKETS.length
                  : (currentProsDef?.summaryBucket ?? 0);

                return (
                  <div className="overflow-x-auto pb-4">
                    <div className="flex items-start min-w-[540px]">
                      {PROSECUTION_SUMMARY_BUCKETS.map((bucketName, bIdx) => {
                        const isAccomplished = isAllComplete || bIdx < activeBucketIdx;
                        const isCurrent = !isAllComplete && bIdx === activeBucketIdx;
                        const isLast = bIdx === PROSECUTION_SUMMARY_BUCKETS.length - 1;
                        const bucketSteps = prosSteps.filter(s => s.summaryBucket === bIdx);
                        const statusLabel: WorkflowStatus = isAccomplished
                          ? 'Done'
                          : isCurrent
                          ? 'In Progress'
                          : 'Pending';

                        return (
                          <div key={bucketName} className="flex-1 flex flex-col items-center relative group">
                            {/* Connecting Line + Circular Node */}
                            <div className="flex items-center w-full">
                              {bIdx > 0 && (
                                <div
                                  className={`h-0.5 flex-1 transition-colors ${
                                    isAllComplete || bIdx <= activeBucketIdx ? 'bg-[#8d1436]' : 'bg-gray-200'
                                  }`}
                                />
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMilestone({
                                    stepId: bIdx + 1,
                                    label: bucketName,
                                    phase: 'prosecution',
                                    status: statusLabel,
                                    startedDate: isCurrent || isAccomplished ? (app.filedDate || app.submittedDate) : undefined,
                                    completedDate: isAccomplished ? (app.filedDate || app.submittedDate) : undefined,
                                    notes:
                                      bucketSteps.length > 0
                                        ? `Covers IPOPHL steps: ${bucketSteps.map(s => s.label).join(', ')}.`
                                        : undefined,
                                    updatedBy: app.handler || 'IPOPHL Examiner / TTBDO',
                                    updatedAt: app.filedDate || app.submittedDate,
                                  })
                                }
                                className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#8d1436] ${
                                  isAccomplished
                                    ? 'bg-[#8d1436] text-white shadow-sm'
                                    : isCurrent
                                    ? 'bg-white border-2 border-[#8d1436] text-[#8d1436] ring-4 ring-[#8d1436]/20'
                                    : 'bg-white border-2 border-gray-200 text-gray-300'
                                }`}
                              >
                                {isAccomplished ? (
                                  <Check className="w-5 h-5 stroke-[2.5]" />
                                ) : isCurrent ? (
                                  <div className="w-3 h-3 rounded-full bg-[#8d1436] animate-pulse" />
                                ) : (
                                  <span className="text-xs font-bold text-gray-400">{bIdx + 1}</span>
                                )}
                              </button>

                              {!isLast && (
                                <div
                                  className={`h-0.5 flex-1 transition-colors ${
                                    isAllComplete || bIdx < activeBucketIdx ? 'bg-[#8d1436]' : 'bg-gray-200'
                                  }`}
                                />
                              )}
                            </div>

                            {/* Step Labels & Operational Dates */}
                            <div className="mt-2 text-center max-w-[120px]">
                              <p
                                className={`text-[11px] font-semibold leading-tight ${
                                  isAccomplished
                                    ? 'text-gray-900'
                                    : isCurrent
                                    ? 'text-[#8d1436]'
                                    : 'text-gray-400'
                                }`}
                              >
                                {bucketName}
                              </p>

                              {isAccomplished && (
                                <span className="text-[10px] text-gray-400 block mt-0.5">
                                  Completed {formatDate(app.filedDate || app.submittedDate)}
                                </span>
                              )}
                              {isCurrent && !isAccomplished && (
                                <span className="text-[10px] text-[#8d1436] font-semibold block mt-0.5">
                                  In Progress
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* ── Layer 2: Expandable Full Timeline Control (FR-02) ── */}
            <div className="border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setShowFullTimeline(prev => !prev)}
                className="w-full flex items-center justify-between py-2 text-xs font-bold text-[#8d1436] hover:text-[#7a1130] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  {showFullTimeline ? 'Hide Full IPOPHL Timeline' : 'See Full IPOPHL Timeline & Branch History'}
                </span>
                {showFullTimeline ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showFullTimeline && (
                <div className="mt-4 pl-4 border-l-2 border-gray-200 space-y-4">
                  {prosSteps.map((step, sIdx) => {
                    const isDone = sIdx < curProsStep;
                    const isCurrent = sIdx === curProsStep;
                    const isConditional = Boolean(step.conditional);
                    const isConversionBranch = step.branch === 'conversion-um';

                    const meta = app.milestones?.[step.id] || {};
                    const prevMeta = sIdx > 0 ? app.milestones?.[prosSteps[sIdx - 1].id] : undefined;
                    const elapsed = getElapsedDuration(prevMeta?.completedDate, meta.completedDate);

                    return (
                      <div key={step.id} className="relative">
                        {/* FR-04 Branch Header for Patent-to-Utility-Model */}
                        {isConversionBranch && sIdx === 9 && (
                          <div className="mb-3 -ml-4 pl-4 py-2 bg-purple-50 border-l-4 border-purple-600 rounded-r-lg">
                            <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                              <CornerDownRight className="w-4 h-4 text-purple-600" />
                              Conversion Branch: Converted to Utility Model
                            </span>
                            <p className="text-[11px] text-purple-700 mt-0.5">
                              Converted from Patent pursuant to IPOPHL Rule 932 following Notice of Final Refusal.
                            </p>
                          </div>
                        )}

                        <div className={`flex items-start gap-3 p-3 rounded-lg border transition-all ${
                          isDone
                            ? 'bg-blue-50/40 border-blue-100'
                            : isCurrent
                            ? 'bg-[#fdf0f3] border-[#e8b0b0]'
                            : 'bg-white border-gray-100'
                        } ${isConditional ? 'ml-6' : ''}`}>
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 ${
                            isDone
                              ? 'bg-blue-600 text-white'
                              : isCurrent
                              ? 'bg-[#8d1436] text-white'
                              : 'bg-gray-100 text-gray-400'
                          }`}>
                            {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : step.id}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedMilestone({
                                  stepId: step.id,
                                  label: step.label,
                                  phase: 'prosecution',
                                  status: isDone ? 'Done' : isCurrent ? 'In Progress' : 'Pending',
                                  startedDate: meta.startedDate,
                                  completedDate: meta.completedDate,
                                  expectedDate: meta.expectedDate,
                                  notes: meta.notes || (isConditional ? 'Conditional examination action invoked based on IPOPHL formality requirements.' : undefined),
                                  updatedBy: meta.updatedBy || app.handler || 'IPOPHL Bureau of Patents',
                                  updatedAt: meta.updatedAt,
                                })}
                                className="text-xs font-bold text-gray-900 text-left hover:text-[#8d1436] hover:underline"
                              >
                                {step.label}
                              </button>
                              {isConditional && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-medium">
                                  Conditional
                                </span>
                              )}
                              {elapsed && (
                                <span className="text-[10px] text-gray-400 font-mono">
                                  ({elapsed})
                                </span>
                              )}
                            </div>

                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {isDone ? `Completed ${formatDate(meta.completedDate || app.filedDate)}` : isCurrent ? `Started ${formatDate(meta.startedDate || app.filedDate)}` : 'Pending'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── FR-03 Read-Only Milestone Detail Modal ── */}
      {selectedMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelectedMilestone(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 overflow-hidden">
            <div className="flex items-start justify-between mb-4 border-b pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8d1436]">
                  {selectedMilestone.phase === 'pre-protection' ? 'Pre-Protection Phase' : 'IPOPHL Prosecution Phase'}
                </span>
                <h3 className="text-base font-bold text-gray-900 leading-tight mt-0.5">
                  {selectedMilestone.label}
                </h3>
              </div>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                selectedMilestone.status === 'Done'
                  ? 'bg-green-100 text-green-800'
                  : selectedMilestone.status === 'Returned'
                  ? 'bg-amber-100 text-amber-800'
                  : selectedMilestone.status === 'In Progress'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-gray-100 text-gray-600'
              }`}>
                {selectedMilestone.status}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-100">
                <div>
                  <p className="text-gray-400 font-medium">Started Date</p>
                  <p className="text-gray-800 font-semibold mt-0.5">{formatDate(selectedMilestone.startedDate) || '—'}</p>
                </div>
                <div>
                  <p className="text-gray-400 font-medium">Completed Date</p>
                  <p className="text-gray-800 font-semibold mt-0.5">{formatDate(selectedMilestone.completedDate) || '—'}</p>
                </div>
                {selectedMilestone.expectedDate && (
                  <div className="col-span-2">
                    <p className="text-gray-400 font-medium">Expected Deadline</p>
                    <p className="text-[#8d1436] font-semibold mt-0.5">{formatDate(selectedMilestone.expectedDate)}</p>
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold text-gray-700 mb-1">Applicant-Visible Notes</p>
                <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-gray-700 leading-relaxed min-h-[60px]">
                  {selectedMilestone.notes || 'No specific notes recorded for this milestone.'}
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
                <span>Updated by: {selectedMilestone.updatedBy || 'TTBDO System'}</span>
                <span>{formatDate(selectedMilestone.updatedAt)}</span>
              </div>
            </div>

            <div className="mt-5 text-right">
              <button
                type="button"
                onClick={() => setSelectedMilestone(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

