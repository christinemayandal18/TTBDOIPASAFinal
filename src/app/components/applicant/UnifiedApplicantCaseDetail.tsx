import { useState } from 'react';
import { Check, AlertTriangle, Clock, Lock } from 'lucide-react';
import {
  IPType, ProsType, MilestoneMetadata,
  PRE_PROTECTION_MAPS, getProsType
} from '../../lib/stageDefinitions';
import { CaseHandlerBadge } from '../shared/CaseHandlerBadge';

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
  currentStep?: number;
  blocked?: boolean;
  blockedReason?: string;
  currentProsStage?: number;
  prosStatus?: string;
  isConvertedToUm?: boolean;
  milestones?: Record<string | number, Partial<MilestoneMetadata>>;
}

interface UnifiedApplicantCaseDetailProps {
  app: CaseDetailApp;
}

interface ProsStageDef {
  label: string;
  sublabel?: string;
  warning?: boolean;
}

/** High-level IPOPHL Prosecution stages matching Admin and Case Handler dashboards. */
const PROS_STAGES: Record<ProsType, ProsStageDef[]> = {
  patent: [
    { label: 'Filed' },
    { label: 'Formality Examination' },
    { label: 'Substantive Examination' },
    { label: 'Granted', sublabel: 'Letters Patent Issued', warning: true },
  ],
  'patent-to-um': [
    { label: 'Filed' },
    { label: 'Formality Examination' },
    { label: 'Substantive Examination' },
    { label: 'Converted to Utility Model' },
    { label: 'Registered', sublabel: 'Certificate Issued' },
  ],
  'utility-model': [
    { label: 'Filed' },
    { label: 'Formality Examination' },
    { label: 'Registered', sublabel: 'Certificate Issued' },
  ],
  trademark: [
    { label: 'Filed' },
    { label: 'Registrability Report' },
    { label: 'Registered', sublabel: 'Certificate Issued' },
  ],
  copyright: [
    { label: 'Filed' },
    { label: 'Registered', sublabel: 'Certificate Issued' },
  ],
  'industrial-design': [
    { label: 'Filed' },
    { label: 'Registrability Report' },
    { label: 'Registered', sublabel: 'Certificate Issued' },
  ],
};

const TYPE_BADGE: Record<string, string> = {
  Patent: 'bg-blue-100 text-blue-800',
  'Utility Model': 'bg-purple-100 text-purple-800',
  'Industrial Design': 'bg-indigo-100 text-indigo-800',
  Trademark: 'bg-green-100 text-green-800',
  Copyright: 'bg-yellow-100 text-yellow-800',
};

type PreStepState = 'accomplished' | 'ongoing' | 'blocked' | 'pending';
type ProsStageState = 'done' | 'active' | 'pending';

function formatDate(d?: string): string {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return d;
  }
}

function PreStepNode({ state }: { state: PreStepState }) {
  if (state === 'accomplished') {
    return (
      <div className="w-9 h-9 rounded-full bg-[#8d1436] flex items-center justify-center flex-shrink-0 shadow-sm">
        <Check className="w-4 h-4 text-white stroke-[3]" />
      </div>
    );
  }
  if (state === 'ongoing') {
    return (
      <div className="w-9 h-9 rounded-full border-2 border-[#8d1436] bg-white flex items-center justify-center flex-shrink-0 ring-4 ring-[#8d1436]/20">
        <div className="w-2.5 h-2.5 rounded-full bg-[#8d1436]" />
      </div>
    );
  }
  if (state === 'blocked') {
    return (
      <div className="w-9 h-9 rounded-full border-2 border-amber-400 bg-amber-50 flex items-center justify-center flex-shrink-0 ring-4 ring-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-500" />
      </div>
    );
  }
  return (
    <div className="w-9 h-9 rounded-full border-2 border-gray-200 bg-white flex items-center justify-center flex-shrink-0">
      <div className="w-2 h-2 rounded-full bg-gray-300" />
    </div>
  );
}

function ProsStageNode({ state, warning }: { state: ProsStageState; warning?: boolean }) {
  if (state === 'done') {
    return (
      <div className="w-9 h-9 rounded-full bg-[#8d1436] flex items-center justify-center flex-shrink-0 shadow-sm">
        <Check className="w-4 h-4 text-white stroke-[3]" />
      </div>
    );
  }
  if (state === 'active') {
    return (
      <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 ring-4 ${warning ? 'border-amber-400 ring-amber-100' : 'border-[#8d1436] ring-[#8d1436]/10'}`}>
        <div className={`w-2.5 h-2.5 rounded-full ${warning ? 'bg-amber-400' : 'bg-[#8d1436]'}`} />
      </div>
    );
  }
  return (
    <div className="w-9 h-9 rounded-full border-2 border-gray-200 bg-white flex items-center justify-center flex-shrink-0">
      <div className="w-2 h-2 rounded-full bg-gray-300" />
    </div>
  );
}

/**
 * Applicant-facing two-phase case detail card aligned with Admin and Case Handler
 * Pre-Protection and Prosecution progress bars. Detailed IPOPHL sub-steps are
 * intentionally hidden from the applicant view.
 */
export function UnifiedApplicantCaseDetail({ app }: UnifiedApplicantCaseDetailProps) {
  const isFiled = app.stage === 'prosecution' || Boolean(app.applicationNo);
  const [activeTab, setActiveTab] = useState<'pre-protection' | 'prosecution'>(
    isFiled ? 'prosecution' : 'pre-protection'
  );

  const preSteps = PRE_PROTECTION_MAPS[app.ipType] || PRE_PROTECTION_MAPS.Patent;
  const prosType = getProsType(app.ipType, app.isConvertedToUm);
  const prosStages = PROS_STAGES[prosType] || PROS_STAGES.patent;

  const curPreStep = isFiled ? preSteps.length : Math.max(0, app.currentStep ?? 0);
  const isPreComplete = curPreStep >= preSteps.length;
  const isPreBlocked = Boolean(app.blocked);
  const activePreStep = preSteps[Math.min(curPreStep, preSteps.length - 1)];

  const isProsComplete =
    app.prosStatus === 'Granted' ||
    app.prosStatus === 'Registered' ||
    app.prosStatus === 'Complete' ||
    (app.currentProsStage ?? 0) >= prosStages.length;
  const curProsStageIdx = isProsComplete
    ? prosStages.length
    : Math.min(Math.max(0, app.currentProsStage ?? 0), prosStages.length - 1);
  const prosPct = isProsComplete ? 100 : Math.round((curProsStageIdx / prosStages.length) * 100);

  const isReturnedByOC = isPreBlocked && !isFiled && curPreStep >= preSteps.length - 1;
  const isRequiresResponse = app.prosStatus?.toLowerCase().includes('response') || false;

  return (
    <div>
      {/* ── Top Case Card Header (matches Admin & Case Handler gradient header) ── */}
      <div className="bg-gradient-to-r from-[#fdf0f3] to-white px-8 py-6">
        <div className="flex items-start justify-between mb-5 gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span
                className="text-xs font-mono bg-white px-2 py-0.5 rounded border border-gray-300 text-gray-700 font-semibold"
                title="Internal TTBDO Application Number"
              >
                TTBDO: {app.ttbdoAppNo || app.id}
              </span>
              {app.applicationNo && (
                <span
                  className="text-xs font-mono text-[#8d1436] font-semibold bg-[#fdf0f3] px-2 py-0.5 rounded border border-[#8d1436]/20"
                  title="Official IPOPHL Application Number"
                >
                  IPOPHL: {app.applicationNo}
                </span>
              )}
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TYPE_BADGE[app.ipType] || 'bg-gray-100 text-gray-700'}`}>
                {app.ipType}
              </span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                isProsComplete
                  ? 'bg-green-100 text-green-700'
                  : isFiled
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-[#fdf0f3] text-[#8d1436] border border-[#e99ab2]'
              }`}>
                {isProsComplete ? (app.prosStatus || 'Completed') : isFiled ? 'Prosecution' : 'Pre-Protection'}
              </span>
              {isReturnedByOC && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <AlertTriangle className="w-3 h-3 text-amber-600 flex-shrink-0" />
                  Returned by OC
                </span>
              )}
              {isRequiresResponse && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold bg-orange-100 text-orange-800 border border-orange-300">
                  <Clock className="w-3 h-3 text-orange-600 flex-shrink-0" />
                  Requires Response
                </span>
              )}
            </div>

            <h3 className="text-xl font-semibold text-gray-900 mb-1 leading-snug">{app.title}</h3>
            {app.description && (
              <p className="text-sm text-gray-600 max-w-3xl mb-1 leading-relaxed">{app.description}</p>
            )}
            {app.secondaryInventors && app.secondaryInventors.length > 0 && (
              <p className="text-xs text-gray-500">+ {app.secondaryInventors.join(', ')}</p>
            )}
          </div>

          {/* Right-side Case Handler attribution badge (shared across all roles) */}
          <CaseHandlerBadge
            name={app.handler}
            email={app.handlerEmail}
            role={app.handlerRole}
            dateText={
              isFiled && app.filedDate
                ? `Filed ${formatDate(app.filedDate)}`
                : `Submitted ${formatDate(app.submittedDate)}`
            }
          />
        </div>

        {/* ── Two-Phase Tab Bar (Pre-Protection & Prosecution) ── */}
        <div className="flex items-center gap-4 border-b border-gray-200/80 mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('pre-protection')}
            className={`pb-2.5 text-xs font-semibold transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'pre-protection'
                ? 'border-[#8d1436] text-[#8d1436]'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <span>Pre-Protection</span>
            <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'pre-protection' ? 'bg-[#8d1436]' : 'bg-gray-300'}`} />
          </button>

          <div className="relative group">
            <button
              type="button"
              onClick={() => isFiled && setActiveTab('prosecution')}
              disabled={!isFiled}
              className={`pb-2.5 text-xs font-semibold transition-all border-b-2 flex items-center gap-2 ${
                !isFiled
                  ? 'border-transparent text-gray-400 cursor-not-allowed opacity-75'
                  : activeTab === 'prosecution'
                  ? 'border-[#8d1436] text-[#8d1436]'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <span>Prosecution</span>
              {!isFiled ? (
                <Lock className="w-3 h-3 text-gray-400" />
              ) : (
                <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'prosecution' ? 'bg-[#8d1436]' : 'bg-gray-300'}`} />
              )}
            </button>
            {!isFiled && (
              <div className="absolute left-0 bottom-full mb-1 hidden group-hover:block z-30 bg-gray-900 text-white text-[11px] px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                Prosecution begins after IPOPHL filing is confirmed.
              </div>
            )}
          </div>
        </div>

        {/* ── PHASE 1: PRE-PROTECTION (Exact Admin/CH CaseProgressBar UI) ── */}
        {activeTab === 'pre-protection' && (
          <div>
            <div className="overflow-x-auto px-2 pt-2 pb-1 -mx-2">
              <div className="flex items-start w-full gap-0 mb-4 min-w-[540px]">
                {preSteps.map((step, idx) => {
                  const state: PreStepState = isPreComplete
                    ? 'accomplished'
                    : idx < curPreStep
                    ? 'accomplished'
                    : idx === curPreStep
                    ? isPreBlocked
                      ? 'blocked'
                      : 'ongoing'
                    : 'pending';
                  const isLast = idx === preSteps.length - 1;

                  return (
                    <div key={step.id} className="flex items-center flex-1 last:flex-none">
                      <div className="flex flex-col items-center gap-2">
                        <PreStepNode state={state} />
                        <div className="text-center" style={{ maxWidth: 88 }}>
                          <p
                            className={`text-xs font-semibold leading-tight ${
                              state === 'accomplished'
                                ? 'text-gray-700'
                                : state === 'ongoing'
                                ? 'text-[#8d1436]'
                                : state === 'blocked'
                                ? 'text-amber-700'
                                : 'text-gray-400'
                            }`}
                          >
                            {state === 'accomplished' ? step.positive : step.negative}
                          </p>
                        </div>
                      </div>
                      {!isLast && (
                        <div
                          className={`flex-1 h-0.5 mx-2 mb-6 ${
                            state === 'accomplished'
                              ? 'bg-[#8d1436]'
                              : state === 'ongoing'
                              ? 'bg-gradient-to-r from-[#8d1436] to-gray-200'
                              : state === 'blocked'
                              ? 'bg-gradient-to-r from-amber-300 to-gray-200'
                              : 'bg-gray-200'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {isPreComplete ? (
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm bg-green-50 border border-green-200 text-green-800">
                <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-green-500" />
                <span className="font-semibold">Pre-Protection Complete — Filed with IPOPHL</span>
              </div>
            ) : (
              <div
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm ${
                  isPreBlocked
                    ? 'bg-amber-50 border border-amber-200 text-amber-800'
                    : 'bg-[#fdf0f3] border border-[#e99ab2] text-gray-700'
                }`}
              >
                <div
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    isPreBlocked ? 'bg-amber-500' : 'bg-[#8d1436]'
                  }`}
                />
                <span className="font-semibold">
                  {isPreBlocked ? 'Documents returned by OC — ' : 'Currently: '}
                </span>
                <span>{activePreStep?.negative}</span>
              </div>
            )}
          </div>
        )}

        {/* ── PHASE 2: PROSECUTION (Exact Admin/CH StageBar UI, detailed steps hidden) ── */}
        {activeTab === 'prosecution' && (
          <div>
            <div className="overflow-x-auto px-2 pt-2 pb-1 -mx-2">
              <div className="flex items-start w-full gap-0 mb-3 min-w-[460px]">
                {prosStages.map((stage, idx) => {
                  const state: ProsStageState = isProsComplete
                    ? 'done'
                    : idx < curProsStageIdx
                    ? 'done'
                    : idx === curProsStageIdx
                    ? 'active'
                    : 'pending';
                  const isLast = idx === prosStages.length - 1;

                  return (
                    <div key={idx} className="flex items-center flex-1 last:flex-none">
                      <div className="flex flex-col items-center gap-2">
                        <ProsStageNode state={state} warning={stage.warning && state === 'active'} />
                        <div className="text-center" style={{ maxWidth: 96 }}>
                          <p
                            className={`text-xs font-semibold leading-tight ${
                              state === 'done'
                                ? 'text-gray-700'
                                : state === 'active'
                                ? stage.warning
                                  ? 'text-amber-700'
                                  : 'text-[#8d1436]'
                                : 'text-gray-400'
                            }`}
                          >
                            {stage.label}
                          </p>
                          {stage.sublabel && state === 'done' && (
                            <p className="text-[10px] text-gray-400 leading-tight mt-0.5">{stage.sublabel}</p>
                          )}
                        </div>
                      </div>
                      {!isLast && (
                        <div
                          className={`flex-1 h-0.5 mx-1.5 mb-6 ${
                            state === 'done'
                              ? 'bg-[#8d1436]'
                              : state === 'active'
                              ? 'bg-gradient-to-r from-[#8d1436] to-gray-200'
                              : 'bg-gray-200'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm ${
                isProsComplete
                  ? 'bg-green-50 border border-green-200 text-green-800'
                  : 'bg-[#fdf0f3] border border-[#e8b0b0] text-gray-700'
              }`}
            >
              <div
                className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                  isProsComplete ? 'bg-green-500' : 'bg-[#8d1436]'
                }`}
              />
              <span className="font-semibold">
                {app.prosStatus === 'Granted'
                  ? 'Granted — Letters Patent Issued'
                  : app.prosStatus === 'Registered'
                  ? 'Registered — Certificate Issued'
                  : isProsComplete
                  ? 'Completed — Certificate Issued'
                  : `Currently: ${prosStages[curProsStageIdx]?.label ?? 'Processing'}`}
              </span>
              <span className="ml-auto text-xs text-gray-500 font-medium">{prosPct}% complete</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
