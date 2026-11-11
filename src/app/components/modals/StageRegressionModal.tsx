import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { AlertTriangle, X, Undo2 } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';

interface StageRegressionModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseId: string;
  caseTitle: string;
  currentStage: string;
  availableStages: string[];
  onRegressionComplete: (newStage: string) => void;
  userRole?: 'admin' | 'case_handler' | 'applicant';
}

export function StageRegressionModal({
  isOpen,
  onClose,
  caseId,
  caseTitle,
  currentStage,
  availableStages,
  onRegressionComplete,
  userRole = 'case_handler',
}: StageRegressionModalProps) {
  const [targetStage, setTargetStage] = useState(availableStages[0] || '');
  const [reason, setReason] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleInitiate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please provide a mandatory reason for stage regression.');
      return;
    }
    setError('');
    setShowConfirm(true);
  };

  const handleExecuteRegression = async () => {
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // 1. Update the case's current stage in ip_cases
      const { error: updateErr } = await supabase
        .from('ip_cases')
        .update({
          current_stage: targetStage,
          status: 'Active',
        })
        .eq('id', caseId);

      if (updateErr) throw updateErr;

      // 2. Insert audit event record in case_threads to preserve milestone history
      const auditMessage = `[STAGE_REGRESSION_AUDIT] Milestone stage regressed from "${currentStage}" to "${targetStage}". Reason: ${reason.trim()}${attachmentName ? ` (Attachment: ${attachmentName})` : ''}`;

      await supabase.from('case_threads').insert({
        case_id: caseId,
        sender_id: user?.id,
        message: auditMessage,
        file_tag: attachmentName ? `regression_audit_${attachmentName}` : null,
      });

      setShowConfirm(false);
      onRegressionComplete(targetStage);
      onClose();
    } catch (err: any) {
      console.error('Stage regression error:', err);
      setError(err?.message || 'Failed to complete stage regression');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40" onClick={onClose} />
        <div className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 overflow-hidden">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
                <Undo2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">Stage Regression &amp; Correction</h3>
                <p className="text-[11px] text-gray-500 truncate max-w-[240px]">{caseTitle}</p>
              </div>
            </div>
            <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleInitiate} className="mt-4 space-y-4 text-xs">
            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Current Stage</label>
              <input
                type="text"
                disabled
                value={currentStage}
                className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg text-gray-600 font-medium"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Regress To Stage</label>
              <select
                value={targetStage}
                onChange={e => setTargetStage(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#8d1436]"
              >
                {availableStages.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Mandatory Reason for Regression <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="Explain why this stage milestone is being regressed or corrected..."
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Optional Supporting Note / Attachment</label>
              <input
                type="text"
                placeholder="e.g. revision_order_chancellor.pdf"
                value={attachmentName}
                onChange={e => setAttachmentName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]"
              />
            </div>

            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                Stage regression creates an immutable audit event in the case history. The applicant's tracking view will immediately reflect the corrected stage.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-[#8d1436] hover:bg-[#7a1130] text-white rounded-lg font-semibold transition-colors"
              >
                Continue to Confirm
              </button>
            </div>
          </form>
        </div>
      </div>

      {showConfirm && (
        <ConfirmDialog
          title="Confirm Stage Regression"
          message={`Are you sure you want to regress this case to "${targetStage}"? This will update the official case stage and log an audit note.`}
          confirmLabel="Yes, Regress Stage"
          cancelLabel="Back"
          variant="warning"
          onConfirm={handleExecuteRegression}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
}

