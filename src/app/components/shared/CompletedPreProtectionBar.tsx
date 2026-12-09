import { Check } from 'lucide-react';
import { PRE_PROTECTION_MAPS, IPType } from '../../lib/stageDefinitions';

interface CompletedPreProtectionBarProps {
  ipType: string;
  filedDate?: string;
}

/**
 * Read-only completed Pre-Protection progress bar displayed under the Pre-Protection
 * tab of Prosecution cases across Applicant, Case Handler, and Admin views.
 */
export function CompletedPreProtectionBar({ ipType, filedDate }: CompletedPreProtectionBarProps) {
  const normalizedType: IPType =
    ipType === 'Utility Model' ||
    ipType === 'Trademark' ||
    ipType === 'Copyright' ||
    ipType === 'Industrial Design'
      ? ipType
      : 'Patent';

  const steps = PRE_PROTECTION_MAPS[normalizedType] || PRE_PROTECTION_MAPS.Patent;

  return (
    <div>
      <div className="overflow-x-auto px-2 pt-2 pb-1 -mx-2">
        <div className="flex items-start w-full gap-0 mb-3 min-w-[520px]">
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1;
            return (
              <div key={step.id} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-[#8d1436] flex items-center justify-center flex-shrink-0 shadow-sm">
                    <Check className="w-4 h-4 text-white stroke-[3]" />
                  </div>
                  <div className="text-center" style={{ maxWidth: 88 }}>
                    <p className="text-xs font-semibold leading-tight text-gray-700">{step.positive}</p>
                  </div>
                </div>
                {!isLast && <div className="flex-1 h-0.5 mx-2 mb-6 bg-[#8d1436]" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm bg-green-50 border border-green-200 text-green-800">
        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-green-500" />
        <span className="font-semibold">Pre-Protection Complete — Filed with IPOPHL</span>
        {filedDate && (
          <span className="ml-auto text-xs text-green-700 font-medium">
            Filed {new Date(filedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        )}
      </div>
    </div>
  );
}
