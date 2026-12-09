import { useState, useMemo, useEffect } from "react";
import { X, User, CalendarDays, StickyNote, Search, Filter, Briefcase, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "./ConfirmDialog";
import { fetchSystemCaseHandlers, SystemCaseHandler } from "../../lib/handlers";

interface AssignHandlerModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: { id: string; title: string; type: string } | null;
  onAssign: (id: string, handlerName: string, deadline?: string, handlerId?: string) => void;
}

const IP_TYPES = ["Patent", "Utility Model", "Trademark", "Copyright", "Industrial Design"];

function WorkloadBar({ count }: { count: number }) {
  const max = 8;
  const pct = Math.min((count / max) * 100, 100);
  const color = count >= 7 ? "bg-red-500" : count >= 5 ? "bg-amber-500" : "bg-[#00563f]";
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`text-[10px] font-bold w-4 text-right ${count >= 7 ? "text-red-600" : count >= 5 ? "text-amber-600" : "text-gray-600"}`}>{count}</span>
    </div>
  );
}

/** Modal used by Admin and OIC to assign an unassigned disclosure to a registered Case Handler. */
export function AssignHandlerModal({ isOpen, onClose, application, onAssign }: AssignHandlerModalProps) {
  const [handlers, setHandlers] = useState<SystemCaseHandler[]>([]);
  const [loadingHandlers, setLoadingHandlers] = useState(false);
  const [selectedHandlerId, setSelectedHandlerId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [ipFilter, setIpFilter] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingHandlers(true);
    fetchSystemCaseHandlers().then(list => {
      if (active) {
        setHandlers(list);
        setLoadingHandlers(false);
      }
    });
    return () => { active = false; };
  }, [isOpen]);

  const filtered = useMemo(() => {
    return handlers.filter(h => {
      const q = search.toLowerCase();
      const matchSearch = !search || h.name.toLowerCase().includes(q) || h.email.toLowerCase().includes(q) || h.position.toLowerCase().includes(q);
      const matchType = !ipFilter || h.specializations.includes(ipFilter);
      return matchSearch && matchType;
    });
  }, [handlers, search, ipFilter]);

  if (!isOpen || !application) return null;

  const selected = handlers.find(h => h.id === selectedHandlerId);

  const handleSubmit = () => {
    if (!selected) { toast.error("Please select a case handler"); return; }
    setIsSubmitting(true);
    Promise.resolve(onAssign(application.id, selected.name, deadline || undefined, selected.id))
      .finally(() => {
        setIsSubmitting(false);
        setSelectedHandlerId("");
        setDeadline("");
        setNotes("");
        setSearch("");
        setIpFilter("");
        onClose();
        toast.success(`Assigned to ${selected.name}${deadline ? ` — deadline ${new Date(deadline).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}`);
      });
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-gray-100 flex items-start justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-gray-900">Assign Case Handler</h2>
            <p className="text-xs text-gray-500 mt-0.5 max-w-[320px] truncate">{application.title}</p>
            <span className="inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{application.type}</span>
          </div>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded hover:bg-gray-100 text-gray-400 flex-shrink-0 ml-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* Search + filter */}
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search handler name or email..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436]"
              />
            </div>
            <div className="relative">
              <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
              <select
                value={ipFilter}
                onChange={e => setIpFilter(e.target.value)}
                className="pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] appearance-none"
              >
                <option value="">All IP Types</option>
                {IP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {/* Handler list with live workload */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 uppercase tracking-wide">
                <User className="w-3.5 h-3.5" />
                Select Case Handler
              </label>
              <div className="flex items-center gap-3 text-[10px] text-gray-400">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#00563f] inline-block" /> Low (≤4)</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> Med (5–6)</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> High (7+)</span>
              </div>
            </div>
            <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 max-h-[240px] overflow-y-auto">
              {loadingHandlers ? (
                <div className="py-6 flex items-center justify-center gap-2 text-gray-400 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading system case handlers...
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-6 text-center text-gray-400 text-xs">No active case handlers found in the system.</div>
              ) : (
                filtered.map(h => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setSelectedHandlerId(h.id)}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors ${selectedHandlerId === h.id ? "bg-[#fdf0f3] border-l-4 border-[#8d1436]" : "hover:bg-gray-50 border-l-4 border-transparent"}`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold ${selectedHandlerId === h.id ? "bg-[#8d1436] text-white" : "bg-gray-100 text-gray-600"}`}>
                      {h.name.split(" ").map(n => n[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-gray-900 truncate">{h.name}</p>
                        {h.activeCases >= 7 && <AlertCircle className="w-3 h-3 text-red-500 flex-shrink-0" />}
                      </div>
                      <p className="text-[10px] text-gray-400 mb-1 truncate">
                        {h.position} · {h.email}
                        {h.specializations.length > 0 ? ` · ${h.specializations.join(", ")}` : ""}
                      </p>
                      <div className="flex items-center gap-1 mb-0.5">
                        <Briefcase className="w-3 h-3 text-gray-400 flex-shrink-0" />
                        <span className="text-[10px] text-gray-500 mr-1">{h.activeCases} active</span>
                        <WorkloadBar count={h.activeCases} />
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
            {selected && selected.activeCases >= 7 && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                {selected.name} has a high caseload ({selected.activeCases} active cases). Consider another handler.
              </div>
            )}
          </div>

          {/* Deadline */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
              <CalendarDays className="w-3.5 h-3.5" />
              Deadline <span className="text-gray-400 font-normal normal-case tracking-normal">(optional)</span>
            </label>
            <input
              type="date"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
              min={today}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm"
            />
            <p className="text-xs text-gray-400 mt-1">The case handler will see this as their processing deadline.</p>
          </div>

          {/* Notes */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
              <StickyNote className="w-3.5 h-3.5" />
              Internal Notes <span className="text-gray-400 font-normal normal-case tracking-normal">(optional)</span>
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add specific instructions or notes for the handler..."
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] resize-none text-sm"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex gap-3 flex-shrink-0">
          <button onClick={onClose} className="flex-1 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors">Cancel</button>
          <button
            onClick={() => {
              if (!selected) { toast.error("Please select a case handler"); return; }
              setConfirmDialog({ title: 'Assign Handler', message: `Assign ${selected.name} as the case handler for "${application.title}"?`, onConfirm: handleSubmit });
            }}
            disabled={isSubmitting || !selected}
            className="flex-1 py-2 text-sm font-semibold bg-[#8d1436] text-white rounded-lg hover:bg-[#7a1130] transition-colors disabled:opacity-40"
          >
            {isSubmitting ? "Assigning..." : "Assign Handler"}
          </button>
        </div>
      </div>
      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel="Assign Handler"
          onConfirm={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
    </div>
  );
}
