import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { fetchSystemCaseHandlers, fetchHandlerNameMap } from '../../lib/handlers';
import { Search, Filter, Trophy, Calendar, FolderOpen, MessageSquare, LayoutGrid, LayoutList, ChevronDown, ChevronUp } from 'lucide-react';
import AdminNav from './AdminNav';
import { LinkFolderModal } from '../modals/LinkFolderModal';
import { UnifiedRemarksModal, UnifiedRemark, UnifiedRemarkReply } from '../modals/UnifiedRemarksModal';

interface AttachedFile { name: string; size: number; uploadedAt: string; folder: 'attached files'; }

interface CompleteCase {
  id: string;
  applicationNo?: string;
  title: string;
  description: string;
  ipType: 'Patent' | 'Utility Model' | 'Industrial Design' | 'Trademark' | 'Copyright';
  caseHandler: string;
  inventorName: string;
  college: string;
  department: string;
  fundingAgency: string;
  contactEmail: string;
  dateDisclosed: string;
  dateCompleted: string;
  outcome: string;
  folderLink?: string;
  attachedFiles?: AttachedFile[];
  unifiedRemarks?: UnifiedRemark[];
  secondaryInventors?: string[];
}

const mockCompletedCases: CompleteCase[] = [];

const ALL_IP_TYPES = ['All', 'Patent', 'Utility Model', 'Industrial Design', 'Trademark', 'Copyright'];
const ALL_HANDLERS = [...new Set(mockCompletedCases.map(c => c.caseHandler))].sort();

const TYPE_COLORS: Record<string, string> = {
  Patent: 'bg-blue-100 text-blue-800',
  'Utility Model': 'bg-purple-100 text-purple-800',
  'Industrial Design': 'bg-indigo-100 text-indigo-800',
  Trademark: 'bg-green-100 text-green-800',
  Copyright: 'bg-yellow-100 text-yellow-800',
};

export default function CompleteCasesDashboard() {
  const [cases, setCases] = useState<CompleteCase[]>([]);
  const [systemHandlers, setSystemHandlers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCompleted() {
      try {
        const [handlerList, casesRes] = await Promise.all([
          fetchSystemCaseHandlers(),
          supabase
            .from('ip_cases')
            .select('*')
            .or('current_stage.in.(Complete,Completed),status.in.(Granted,Registered,Complete,Completed)')
            .order('updated_at', { ascending: false }),
        ]);
        setSystemHandlers(handlerList.map(h => h.name));

        const data = casesRes.data;
        if (data && data.length > 0) {
          const caseIds = data.map(r => r.id);
          const handlerIds = data.map(r => r.assigned_handler_id).filter(Boolean);
          const [handlerMap, discRes] = await Promise.all([
            fetchHandlerNameMap(handlerIds),
            supabase.from('disclosures').select('case_id, form_data').in('case_id', caseIds),
          ]);
          const discMap: Record<string, any> = {};
          (discRes.data || []).forEach(d => { discMap[d.case_id] = d.form_data || {}; });

          const mapped: CompleteCase[] = data.map((row) => {
            const fd = discMap[row.id] || {};
            const hInfo = row.assigned_handler_id ? handlerMap[row.assigned_handler_id] : null;
            return {
              id: row.id,
              applicationNo: row.ipophl_app_no || row.ttbdo_app_no || row.id.slice(0, 8),
              title: row.title,
              description: fd.description || row.title,
              ipType: (row.ip_type || 'Patent') as any,
              caseHandler: hInfo ? hInfo.name : 'Unassigned',
              inventorName: fd.primaryInventor || fd.inventors?.[0]?.name || 'UPLB Researcher',
              college: fd.college || 'University of the Philippines Los Baños',
              department: fd.department || 'TTBDO',
              fundingAgency: fd.fundingSource || 'University Funds',
              contactEmail: fd.contactEmail || fd.inventors?.[0]?.email || '',
              dateDisclosed: row.created_at ? row.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
              dateCompleted: row.updated_at ? row.updated_at.split('T')[0] : new Date().toISOString().split('T')[0],
              outcome: row.status || 'Completed & Certified',
              folderLink: row.folder_link || undefined,
              secondaryInventors: Array.isArray(fd.inventors) ? fd.inventors.slice(1).map((i: any) => i.name).filter(Boolean) : undefined,
            };
          });
          setCases(mapped);
        } else {
          setCases([]);
        }
      } catch (err) {
        console.warn('Complete cases load notice:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchCompleted();
  }, []);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [filterHandler, setFilterHandler] = useState('All');
  const [compactView, setCompactView] = useState(false);
  const [folderCase, setFolderCase] = useState<CompleteCase | null>(null);
  const [remarksCase, setRemarksCase] = useState<CompleteCase | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Set<string>>(new Set());
  const toggleDetails = (id: string) => setExpandedDetails(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const filtered = cases.filter(c => {
    const matchSearch = !search || c.title.toLowerCase().includes(search.toLowerCase()) || c.inventorName.toLowerCase().includes(search.toLowerCase()) || (c.applicationNo ?? '').toLowerCase().includes(search.toLowerCase());
    const matchType = filterType === 'All' || c.ipType === filterType;
    const matchHandler = filterHandler === 'All' || c.caseHandler === filterHandler;
    return matchSearch && matchType && matchHandler;
  });

  const update = (id: string, patch: Partial<CompleteCase>) => setCases(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c));
  const handleSaveFolder = (id: string, link: string) => update(id, { folderLink: link });
  const handleAttachFiles = (id: string, files: AttachedFile[]) => update(id, { attachedFiles: files });
  const handleAddRemark = (id: string, remark: UnifiedRemark) => {
    setCases(prev => prev.map(c => c.id === id ? { ...c, unifiedRemarks: [...(c.unifiedRemarks ?? []), remark] } : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? { ...prev, unifiedRemarks: [...(prev.unifiedRemarks ?? []), remark] } : null);
  };
  const handleMarkResolved = (id: string, remarkId: string) => {
    const patch = (c: CompleteCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, resolved: true } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };
  const handleMarkRead = (id: string, remarkId: string) => {
    const patch = (c: CompleteCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, read: true } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };
  const handleAddReply = (id: string, remarkId: string, reply: UnifiedRemarkReply) => {
    const patch = (c: CompleteCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, replies: [...(r.replies ?? []), reply] } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };

  const typeCounts = ALL_IP_TYPES.slice(1).reduce((acc, t) => { acc[t] = cases.filter(c => c.ipType === t).length; return acc; }, {} as Record<string, number>);
  const unreadCount = (c: CompleteCase) => (c.unifiedRemarks ?? []).filter(r => !r.read && r.role !== 'admin').length;

  return (
    <div className="min-h-screen bg-gray-50 flex pt-14">
      <AdminNav />
      <div className="flex-1 min-w-0 max-w-[1600px] p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-1 text-gray-900">Completed Cases</h1>
          <p className="text-gray-600 text-sm">IP applications that have been successfully registered or granted</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-5">
          <div className="p-4 flex flex-wrap gap-3 items-center">
            <div className="flex-1 min-w-[240px] relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input type="text" placeholder="Search by title, inventor, or application no..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-500 flex-shrink-0" />
              <select value={filterType} onChange={e => setFilterType(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm">
                <option value="All">All IP Types</option>
                {ALL_IP_TYPES.slice(1).map(t => <option key={t} value={t}>{t} ({typeCounts[t]})</option>)}
              </select>
              <select value={filterHandler} onChange={e => setFilterHandler(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm">
                <option value="All">All Case Handlers</option>
                {systemHandlers.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
            <div className="flex rounded-lg border border-gray-200 overflow-hidden ml-auto">
              <button onClick={() => setCompactView(false)} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${!compactView ? 'bg-[#8d1436] text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                <LayoutGrid className="w-3.5 h-3.5" /> Cards
              </button>
              <button onClick={() => setCompactView(true)} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${compactView ? 'bg-[#8d1436] text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                <LayoutList className="w-3.5 h-3.5" /> Compact
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-gray-400 mb-4">Showing {filtered.length} of {cases.length} completed cases</p>

        {compactView ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Title</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">IP Type</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Outcome</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Completed</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Handler</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(case_ => {
                  const unread = unreadCount(case_);
                  return (
                    <tr key={case_.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-xs font-mono text-[#00563f] font-semibold whitespace-nowrap">{case_.applicationNo ?? case_.id}</td>
                      <td className="px-4 py-3 max-w-[220px]">
                        <p className="text-sm font-medium text-gray-900 truncate" title={case_.title}>{case_.title}</p>
                        <p className="text-xs text-gray-500 truncate">{case_.inventorName}</p>
                      </td>
                      <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TYPE_COLORS[case_.ipType] ?? 'bg-gray-100 text-gray-700'}`}>{case_.ipType}</span></td>
                      <td className="px-4 py-3 text-xs text-gray-700 whitespace-nowrap">{case_.outcome}</td>
                      <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{new Date(case_.dateCompleted).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                      <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">{case_.caseHandler}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => setFolderCase(case_)} className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-[#00563f]" title="View Folder"><FolderOpen className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setRemarksCase(case_)} className="relative p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-[#8d1436]" title="Remarks">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {unread > 0 && <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-[#8d1436] text-white rounded-full text-[8px] flex items-center justify-center font-bold">{unread}</span>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="py-12 text-center"><p className="text-gray-500 text-sm">No completed cases found.</p></div>}
          </div>
        ) : (
        <div className="space-y-5">
          {filtered.map(case_ => {
            const unread = unreadCount(case_);
            const remarksCount = (case_.unifiedRemarks ?? []).length;
            return (
              <div key={case_.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="bg-gradient-to-r from-green-50 to-white px-8 py-5">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {case_.applicationNo && <span className="text-xs font-mono text-[#00563f] font-semibold">{case_.applicationNo}</span>}
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${TYPE_COLORS[case_.ipType] ?? 'bg-gray-100 text-gray-700'}`}>{case_.ipType}</span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800"><Trophy className="w-3 h-3" />Complete</span>
                      </div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-1">{case_.title}</h3>
                      <p className="text-sm text-gray-600 max-w-3xl">{case_.description}</p>
                    </div>
                    <div className="text-right ml-8 flex-shrink-0">
                      <p className="text-xs text-gray-500">Case Handler</p>
                      <p className="text-sm font-semibold text-gray-900">{case_.caseHandler}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2.5 px-4 py-2.5 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
                    <Trophy className="w-4 h-4 text-green-600 flex-shrink-0" />
                    <span className="font-semibold">{case_.outcome}</span>
                    <span className="ml-auto flex items-center gap-1.5 text-xs text-green-700"><Calendar className="w-3.5 h-3.5" />Completed {new Date(case_.dateCompleted).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                  </div>
                </div>

                {/* Collapsible details toggle */}
                <div className="border-t border-gray-100">
                  <button onClick={() => toggleDetails(case_.id)} className="w-full flex items-center justify-between px-8 py-3 text-xs text-gray-500 hover:bg-gray-50 transition-colors font-medium">
                    <span className="flex items-center gap-1.5">{expandedDetails.has(case_.id) ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {expandedDetails.has(case_.id) ? 'Hide Details' : 'Show Inventor & Case Details'}
                    </span>
                    {!expandedDetails.has(case_.id) && <span className="text-[10px] text-gray-400">Click to expand</span>}
                  </button>
                </div>
                {expandedDetails.has(case_.id) && (
                <div className="px-8 py-6 grid grid-cols-2 gap-6 border-t border-gray-100">
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Inventor Details</h4>
                    <div className="space-y-2">
                      <div><p className="text-xs text-gray-500">Name</p><p className="text-sm font-medium text-gray-900">{case_.inventorName}</p></div>
                      <div><p className="text-xs text-gray-500">College</p><p className="text-sm text-gray-900">{case_.college}</p></div>
                      <div><p className="text-xs text-gray-500">Department</p><p className="text-sm text-gray-900">{case_.department}</p></div>
                    </div>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Processing Information</h4>
                    <div className="space-y-2">
                      <div><p className="text-xs text-gray-500">Date Disclosed</p><p className="text-sm font-medium text-gray-900">{new Date(case_.dateDisclosed).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p></div>
                      <div><p className="text-xs text-gray-500">Funding Agency</p><p className="text-sm text-gray-900">{case_.fundingAgency}</p></div>
                      <div><p className="text-xs text-gray-500">Contact Email</p><p className="text-sm text-gray-900">{case_.contactEmail}</p></div>
                    </div>
                  </div>
                  {case_.description && (
                    <div className="col-span-2 border-t border-gray-100 pt-4">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Description</p>
                      <p className="text-sm text-gray-700 leading-relaxed">{case_.description}</p>
                    </div>
                  )}
                  {case_.secondaryInventors?.length ? (
                    <div className="col-span-2 border-t border-gray-100 pt-4">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">Secondary Inventors</p>
                      <div className="flex flex-wrap gap-2">
                        {case_.secondaryInventors.map((n, i) => <span key={i} className="text-xs text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full">{n}</span>)}
                      </div>
                    </div>
                  ) : null}
                </div>
                )}

                <div className="px-8 py-4 bg-gray-50 border-t border-gray-200 flex items-center gap-2">
                  <button onClick={() => setFolderCase(case_)} className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-xs font-medium">
                    <FolderOpen className={`w-3.5 h-3.5 ${case_.folderLink ? 'text-[#00563f]' : ''}`} />
                    {`View Folder${case_.attachedFiles?.length ? ` (${case_.attachedFiles.length})` : ''}`}
                  </button>
                  <button onClick={() => setRemarksCase(case_)} className="relative flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-xs font-medium">
                    <MessageSquare className={`w-3.5 h-3.5 ${remarksCount ? 'text-[#8d1436]' : ''}`} />
                    Remarks{remarksCount ? ` (${remarksCount})` : ''}
                    {unread > 0 && <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-[#8d1436] text-white rounded-full text-[9px] flex items-center justify-center font-bold">{unread}</span>}
                  </button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && <div className="bg-white rounded-xl shadow-sm border border-gray-200 py-16 text-center"><p className="text-gray-500 text-sm">No completed cases found.</p></div>}
        </div>
        )}
      </div>

      <LinkFolderModal isOpen={!!folderCase} onClose={() => setFolderCase(null)} item={folderCase} onSave={handleSaveFolder} onAttachFiles={handleAttachFiles} />
      <UnifiedRemarksModal isOpen={!!remarksCase} onClose={() => setRemarksCase(null)} item={remarksCase} currentRole="admin" onAddRemark={handleAddRemark} onMarkResolved={handleMarkResolved} onMarkRead={handleMarkRead} onAddReply={handleAddReply} />
    </div>
  );
}
