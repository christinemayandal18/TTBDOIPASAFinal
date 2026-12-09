import { useState, useEffect, useCallback } from 'react';
import { Search, Filter, Eye, X } from 'lucide-react';
import AdminNav from './AdminNav';
import { AssignHandlerModal } from '../modals/AssignHandlerModal';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';

interface UnassignedApplication {
  id: string;
  dbId: string;
  dateDisclosed: string;
  publicDisclosureDate?: string;
  title: string;
  description?: string;
  ipType: string;
  inventorName: string;
  applicantEmail?: string;
  college: string;
  department: string;
  fundingAgency?: string;
}

function CaseDetailsPanel({ app, onClose }: { app: UnassignedApplication; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end pointer-events-none">
      <div
        className="absolute inset-0 bg-black/30 pointer-events-auto"
        onClick={onClose}
      />
      <div className="relative pointer-events-auto bg-white shadow-2xl border-l border-gray-200 h-full w-full max-w-md overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <p className="text-xs text-[#8d1436] font-semibold uppercase tracking-wide">Case Details</p>
            <h2 className="text-base font-bold text-gray-900 leading-tight mt-0.5">{app.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-6 space-y-6">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-gray-500">{app.id}</span>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getTypeColor(app.ipType)}`}>
              {app.ipType}
            </span>
          </div>

          {app.description && (
            <div className="bg-gray-50 rounded-xl border border-gray-100 px-4 py-4">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Abstract</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{app.description}</p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Primary Inventor</h3>
            <div className="space-y-2">
              <div>
                <p className="text-xs text-gray-500">Name</p>
                <p className="text-sm font-semibold text-gray-900">{app.inventorName}</p>
              </div>
              {app.applicantEmail && (
                <div>
                  <p className="text-xs text-gray-500">Applicant Email</p>
                  <a href={`mailto:${app.applicantEmail}`} className="text-sm text-blue-600 hover:underline">{app.applicantEmail}</a>
                </div>
              )}
              <div>
                <p className="text-xs text-gray-500">College</p>
                <p className="text-sm text-gray-900">{app.college}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Department / Institute</p>
                <p className="text-sm text-gray-900">{app.department}</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Submission</h3>
            <div className="space-y-2">
              <div>
                <p className="text-xs text-gray-500">Date Disclosed</p>
                <p className="text-sm font-semibold text-gray-900">
                  {new Date(app.dateDisclosed).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              </div>
              {app.publicDisclosureDate && (
                <div>
                  <p className="text-xs text-gray-500">Public Disclosure Date</p>
                  <p className="text-sm font-semibold text-gray-900">
                    {new Date(app.publicDisclosureDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                </div>
              )}
            </div>
          </div>

          {app.fundingAgency && (
            <div>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Funding</h3>
              <p className="text-sm text-gray-900">{app.fundingAgency}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getTypeColor(type: string) {
  switch (type) {
    case 'Patent':            return 'bg-blue-100 text-blue-800';
    case 'Trademark':         return 'bg-green-100 text-green-800';
    case 'Utility Model':     return 'bg-purple-100 text-purple-800';
    case 'Industrial Design': return 'bg-indigo-100 text-indigo-800';
    case 'Copyright':         return 'bg-yellow-100 text-yellow-800';
    default:                  return 'bg-gray-100 text-gray-800';
  }
}

/** Admin & OIC queue for incoming disclosures awaiting Case Handler assignment. */
export default function ApplicationsDatabase() {
  const [applications, setApplications] = useState<UnassignedApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedApp, setSelectedApp] = useState<UnassignedApplication | null>(null);
  const [detailsApp, setDetailsApp] = useState<UnassignedApplication | null>(null);

  const fetchUnassigned = useCallback(async () => {
    setLoading(true);
    try {
      const { data: rows } = await supabase
        .from('ip_cases')
        .select('*')
        .is('assigned_handler_id', null)
        .order('created_at', { ascending: false });

      if (!rows || rows.length === 0) {
        setApplications([]);
        return;
      }

      const caseIds = rows.map(r => r.id);
      const applicantIds = Array.from(new Set(rows.map(r => r.applicant_id).filter(Boolean)));

      const [{ data: discRows }, { data: applicantProfiles }] = await Promise.all([
        supabase.from('disclosures').select('case_id, form_data').in('case_id', caseIds),
        applicantIds.length > 0
          ? supabase.from('profiles').select('id, full_name, first_name, last_name, email, college, department').in('id', applicantIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const discMap: Record<string, any> = {};
      (discRows || []).forEach(d => { discMap[d.case_id] = d.form_data || {}; });

      const profMap: Record<string, any> = {};
      (applicantProfiles || []).forEach(p => { profMap[p.id] = p; });

      const mapped: UnassignedApplication[] = rows.map(row => {
        const fd = discMap[row.id] || {};
        const prof = row.applicant_id ? profMap[row.applicant_id] : null;
        const profName = prof
          ? ((prof.full_name || '').trim() || `${prof.first_name || ''} ${prof.last_name || ''}`.trim())
          : '';
        return {
          id: row.ttbdo_app_no || row.id,
          dbId: row.id,
          dateDisclosed: row.created_at ? row.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
          publicDisclosureDate: fd.publicDisclosureDate || undefined,
          title: row.title,
          description: fd.description || undefined,
          ipType: row.ip_type || 'Patent',
          inventorName: fd.primaryInventor || fd.inventors?.[0]?.name || profName || 'UPLB Researcher',
          applicantEmail: fd.contactEmail || fd.inventors?.[0]?.email || prof?.email || undefined,
          college: fd.college || prof?.college || 'University of the Philippines Los Baños',
          department: fd.department || prof?.department || 'TTBDO',
          fundingAgency: fd.fundingSource || undefined,
        };
      });

      setApplications(mapped);
    } catch (err) {
      console.warn('Unassigned cases load notice:', err);
      setApplications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnassigned();
    const onFocus = () => { fetchUnassigned(); };
    window.addEventListener('focus', onFocus);
    const channel = supabase
      .channel('admin_unassigned_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ip_cases' }, () => { fetchUnassigned(); })
      .subscribe();
    return () => {
      window.removeEventListener('focus', onFocus);
      supabase.removeChannel(channel);
    };
  }, [fetchUnassigned]);

  const filteredApplications = applications.filter(app => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      app.title.toLowerCase().includes(q) ||
      app.inventorName.toLowerCase().includes(q) ||
      app.id.toLowerCase().includes(q);
    const matchesType = selectedType === 'All' || app.ipType === selectedType;
    return matchesSearch && matchesType;
  });

  const handleAssign = async (id: string, handlerName: string, deadline?: string, handlerId?: string) => {
    const target = applications.find(a => a.id === id || a.dbId === id);
    if (!target || !handlerId) {
      toast.error('Unable to resolve selected case handler ID.');
      return;
    }

    try {
      const dueDate = deadline || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const { error: updateErr } = await supabase
        .from('ip_cases')
        .update({
          assigned_handler_id: handlerId,
          status: 'Assigned',
          due_date: dueDate,
          updated_at: new Date().toISOString(),
        })
        .eq('id', target.dbId);

      if (updateErr) {
        toast.error(updateErr.message || 'Failed to assign case handler.');
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from('case_progress').insert({
        case_id: target.dbId,
        stage: 'Pre-Protection',
        step_name: 'Case Handler Assigned',
        step_index: 2,
        is_completed: true,
        completed_at: new Date().toISOString(),
        updated_by: user?.id || null,
      });

      await supabase.from('disclosures').update({ is_editable: false }).eq('case_id', target.dbId);

      setApplications(prev => prev.filter(a => a.dbId !== target.dbId));
    } catch (e) {
      console.warn('Handler assignment sync error:', e);
      toast.error('Failed to assign case handler.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex pt-14">
      <AdminNav />
      <div className="flex-1 min-w-0 max-w-[1600px] p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-2 text-gray-900">Unassigned Cases</h1>
          <p className="text-gray-600">Unassigned IP applications awaiting case handler assignment</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="p-4 border-b border-gray-200 flex flex-wrap gap-4">
            <div className="flex-1 min-w-[300px] relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by title, case ID, or inventor name..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-500" />
              <select
                value={selectedType}
                onChange={e => setSelectedType(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm"
              >
                <option>All</option>
                <option>Patent</option>
                <option>Utility Model</option>
                <option>Industrial Design</option>
                <option>Trademark</option>
                <option>Copyright</option>
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Date Disclosed</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Application Title</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">IP Type</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Inventor Name</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">College</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Department</th>
                  <th className="px-6 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {filteredApplications.map(app => (
                  <tr key={app.dbId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                      {new Date(app.dateDisclosed).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 max-w-xs">
                      <div className="text-[11px] font-mono text-[#8d1436]">{app.id}</div>
                      <div className="truncate" title={app.title}>{app.title}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getTypeColor(app.ipType)}`}>
                        {app.ipType}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{app.inventorName}</td>
                    <td className="px-6 py-4 text-sm text-gray-600 max-w-[160px]">
                      <div className="truncate" title={app.college}>{app.college}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 max-w-[140px]">
                      <div className="truncate" title={app.department}>{app.department}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setDetailsApp(app)}
                          className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors text-xs font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Details
                        </button>
                        <button
                          onClick={() => setSelectedApp(app)}
                          className="px-3 py-1.5 bg-[#8d1436] text-white rounded-lg hover:bg-[#7a1130] transition-colors text-xs font-medium"
                        >
                          Assign Case Handler
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && filteredApplications.length === 0 && (
            <div className="text-center py-12">
              <p className="text-gray-500 text-sm">No unassigned applications awaiting case handler assignment.</p>
            </div>
          )}
        </div>

        <div className="mt-4 text-sm text-gray-500">
          Showing {filteredApplications.length} of {applications.length} unassigned applications
        </div>
      </div>

      <AssignHandlerModal
        isOpen={!!selectedApp}
        onClose={() => setSelectedApp(null)}
        application={selectedApp ? { id: selectedApp.id, title: selectedApp.title, type: selectedApp.ipType } : null}
        onAssign={handleAssign}
      />

      {detailsApp && (
        <CaseDetailsPanel app={detailsApp} onClose={() => setDetailsApp(null)} />
      )}
    </div>
  );
}
