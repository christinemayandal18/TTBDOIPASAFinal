import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { fetchSystemCaseHandlers, fetchHandlerNameMap } from '../../lib/handlers';
import {
  fetchRemarksForCases,
  createCaseRemark,
  replyToCaseRemark,
  markCaseRemarkRead,
  markCaseRemarkResolved,
} from '../../lib/caseCommunications';
import { fetchApplicantProfileMap, resolveConsistentCaseDetails } from '../../lib/caseDetails';
import { Search, Filter, ExternalLink, MessageSquare, FolderOpen } from 'lucide-react';
import AdminNav from './AdminNav';
import { UnifiedRemarksModal, UnifiedRemark, UnifiedRemarkReply } from '../modals/UnifiedRemarksModal';

interface AllCase {
  id: string; applicationNo: string; title: string;
  ipType: 'Patent' | 'Utility Model' | 'Industrial Design' | 'Trademark' | 'Copyright';
  caseHandler: string; inventorName: string; college: string; department: string;
  dateDisclosed: string; filedDate?: string;
  status: 'Ongoing' | 'Completed'; currentStage: string;
  folderLink?: string; unifiedRemarks?: UnifiedRemark[];
}

const mockAllCases: AllCase[] = [];

const ALL_HANDLERS = [...new Set(mockAllCases.map(c => c.caseHandler))].sort();
const ALL_COLLEGES = [...new Set(mockAllCases.map(c => c.college))].sort();
const TYPE_COLORS: Record<string, string> = { Patent: 'bg-blue-100 text-blue-800', 'Utility Model': 'bg-purple-100 text-purple-800', 'Industrial Design': 'bg-indigo-100 text-indigo-800', Trademark: 'bg-green-100 text-green-800', Copyright: 'bg-yellow-100 text-yellow-800' };

export default function AllCasesDashboard() {
  const [cases, setCases] = useState<AllCase[]>([]);
  const [systemHandlers, setSystemHandlers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCases() {
      try {
        const [handlerList, casesRes] = await Promise.all([
          fetchSystemCaseHandlers(),
          supabase.from('ip_cases').select('*').order('created_at', { ascending: false }),
        ]);
        setSystemHandlers(handlerList.map(h => h.name));

        const data = casesRes.data;
        if (data && data.length > 0) {
          const caseIds = data.map(r => r.id);
          const handlerIds = data.map(r => r.assigned_handler_id).filter(Boolean);
          const applicantIds = data.map(r => r.applicant_id).filter(Boolean);
          const [handlerMap, applicantMap, discRes, remarksMap] = await Promise.all([
            fetchHandlerNameMap(handlerIds),
            fetchApplicantProfileMap(applicantIds),
            supabase.from('disclosures').select('case_id, form_data').in('case_id', caseIds),
            fetchRemarksForCases(caseIds),
          ]);
          const discMap: Record<string, any> = {};
          (discRes.data || []).forEach(d => { discMap[d.case_id] = d.form_data || {}; });

          const mapped: AllCase[] = data.map((row) => {
            const fd = discMap[row.id] || {};
            const details = resolveConsistentCaseDetails(row, fd, row.applicant_id ? applicantMap[row.applicant_id] : null);
            const hInfo = row.assigned_handler_id ? handlerMap[row.assigned_handler_id] : null;
            const isComplete = row.current_stage === 'Complete' || row.current_stage === 'Completed' || row.status === 'Granted' || row.status === 'Registered' || row.status === 'Completed';
            return {
              id: row.id,
              applicationNo: row.ipophl_app_no || row.ttbdo_app_no || row.id.slice(0, 8),
              title: row.title,
              ipType: (row.ip_type || 'Patent') as any,
              caseHandler: hInfo ? hInfo.name : 'Unassigned',
              inventorName: details.inventorName,
              college: details.college,
              department: details.department,
              dateDisclosed: details.dateDisclosed,
              status: isComplete ? 'Completed' : 'Ongoing',
              currentStage: !row.assigned_handler_id ? 'Unassigned' : (row.current_stage || 'Pre-Protection'),
              folderLink: details.folderLink,
              unifiedRemarks: remarksMap[row.id] || [],
            };
          });
          setCases(mapped);
        } else {
          setCases([]);
        }
      } catch (err) {
        console.warn('All cases load notice:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchCases();
  }, []);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterHandler, setFilterHandler] = useState('All');
  const [filterCollege, setFilterCollege] = useState('All');
  const [remarksCase, setRemarksCase] = useState<AllCase | null>(null);

  const liveColleges = [...new Set(cases.map(c => c.college).filter(Boolean))].sort();
  const availableDepartments = filterCollege === 'All' ? [] : [...new Set(cases.filter(c => c.college === filterCollege).map(c => c.department).filter(Boolean))].sort();
  const [filterDepartment, setFilterDepartment] = useState('All');

  const IP_TYPES = ['Patent', 'Utility Model', 'Industrial Design', 'Trademark', 'Copyright'];
  const typeCounts = IP_TYPES.reduce((acc, t) => { acc[t] = cases.filter(c => c.ipType === t).length; return acc; }, {} as Record<string, number>);

  const filtered = cases.filter(c => {
    const matchSearch     = !search || c.title.toLowerCase().includes(search.toLowerCase()) || c.inventorName.toLowerCase().includes(search.toLowerCase()) || c.applicationNo.toLowerCase().includes(search.toLowerCase());
    const matchType       = filterType    === 'All' || c.ipType    === filterType;
    const matchStatus     = filterStatus  === 'All' || c.status    === filterStatus;
    const matchHandler    = filterHandler === 'All' || c.caseHandler === filterHandler;
    const matchCollege    = filterCollege    === 'All' || c.college    === filterCollege;
    const matchDepartment = filterDepartment === 'All' || c.department === filterDepartment;
    return matchSearch && matchType && matchStatus && matchHandler && matchCollege && matchDepartment;
  });

  const handleAddRemark = async (id: string, remark: UnifiedRemark) => {
    const saved = await createCaseRemark(id, 'admin', remark.text, remark.attachmentName);
    const finalRemark = saved ? { ...saved, fileUrl: remark.fileUrl } : remark;
    setCases(prev => prev.map(c => c.id === id ? { ...c, unifiedRemarks: [...(c.unifiedRemarks ?? []), finalRemark] } : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? { ...prev, unifiedRemarks: [...(prev.unifiedRemarks ?? []), finalRemark] } : null);
  };
  const handleMarkResolved = (id: string, remarkId: string) => {
    markCaseRemarkResolved(remarkId);
    const patch = (c: AllCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, resolved: true, read: true } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };
  const handleMarkRead = (id: string, remarkId: string) => {
    markCaseRemarkRead(remarkId);
    const patch = (c: AllCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, read: true } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };
  const handleAddReply = async (id: string, remarkId: string, reply: UnifiedRemarkReply) => {
    const saved = await replyToCaseRemark(id, remarkId, 'admin', reply.text, reply.attachmentName);
    const finalReply = saved ? { ...saved, fileUrl: reply.fileUrl } : reply;
    const patch = (c: AllCase) => ({ ...c, unifiedRemarks: (c.unifiedRemarks ?? []).map(r => r.id === remarkId ? { ...r, replies: [...(r.replies ?? []), finalReply] } : r) });
    setCases(prev => prev.map(c => c.id === id ? patch(c) : c));
    if (remarksCase?.id === id) setRemarksCase(prev => prev ? patch(prev) : null);
  };

  const unreadCount = (c: AllCase) => (c.unifiedRemarks ?? []).filter(r => !r.read && r.role !== 'admin').length;

  return (
    <div className="min-h-screen bg-gray-50 flex pt-14">
      <AdminNav />
      <div className="flex-1 min-w-0 max-w-[1600px] p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-1 text-gray-900">All Cases</h1>
          <p className="text-gray-600 text-sm">All IP applications filed at IPOPHL — ongoing and completed</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="p-4 flex flex-wrap gap-3">
            <div className="flex-1 min-w-[240px] relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input type="text" placeholder="Search by title, inventor, or application no..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="h-4 w-4 text-gray-500 flex-shrink-0" />
              <select value={filterType} onChange={e => setFilterType(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm">
                <option value="All">All IP Types</option>
                {IP_TYPES.map(t => <option key={t} value={t}>{t} ({typeCounts[t] ?? 0})</option>)}
              </select>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm">
                <option value="All">All Statuses</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
              </select>
              <select value={filterHandler} onChange={e => setFilterHandler(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm">
                <option value="All">All Case Handlers</option>
                {systemHandlers.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
              <select value={filterCollege} onChange={e => { setFilterCollege(e.target.value); setFilterDepartment('All'); }} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm max-w-[220px]">
                <option value="All">All Colleges</option>
                {liveColleges.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {filterCollege !== 'All' && (
                <select value={filterDepartment} onChange={e => setFilterDepartment(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] bg-white text-sm max-w-[220px]">
                  <option value="All">All Departments</option>
                  {availableDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 mb-5 text-sm">
          <span className="text-gray-500">Showing <span className="font-semibold text-gray-900">{filtered.length}</span> of <span className="font-semibold text-gray-900">{cases.length}</span> cases</span>
          <span className="text-gray-300">|</span>
          <span className="text-blue-700 font-medium">{filtered.filter(c => c.status === 'Ongoing').length} ongoing</span>
          <span className="text-green-700 font-medium">{filtered.filter(c => c.status === 'Completed').length} completed</span>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Application No.</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Title</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">IP Type</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Case Handler</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Primary Inventor</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">College</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Department</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Current Stage</th>
                  <th className="px-5 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(case_ => {
                  const unread = unreadCount(case_);
                  const remarksCount = (case_.unifiedRemarks ?? []).length;
                  return (
                    <tr key={case_.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="text-xs font-mono text-[#8d1436] font-semibold">{case_.applicationNo}</span>
                      </td>
                      <td className="px-5 py-4 max-w-[200px]">
                        <p className="text-sm font-medium text-gray-900 truncate" title={case_.title}>{case_.title}</p>
                        <p className="text-xs text-gray-500 truncate">{case_.college}</p>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLORS[case_.ipType] ?? 'bg-gray-100 text-gray-700'}`}>{case_.ipType}</span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-700 whitespace-nowrap">{case_.caseHandler}</td>
                      <td className="px-5 py-4 text-sm text-gray-700 whitespace-nowrap">{case_.inventorName}</td>
                      <td className="px-5 py-4 text-xs text-gray-600 max-w-[160px]"><span className="block truncate" title={case_.college}>{case_.college}</span></td>
                      <td className="px-5 py-4 text-xs text-gray-600 max-w-[140px]"><span className="block truncate" title={case_.department}>{case_.department}</span></td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${case_.status === 'Completed' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>{case_.status}</span>
                      </td>
                      <td className="px-5 py-4 text-xs text-gray-600 whitespace-nowrap max-w-[140px]">
                        <span className="truncate block" title={case_.currentStage}>{case_.currentStage}</span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {case_.folderLink ? (
                            <a href={case_.folderLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-2.5 py-1.5 border border-gray-200 text-[#00563f] rounded-lg hover:bg-green-50 transition-colors text-xs font-medium">
                              <ExternalLink className="w-3.5 h-3.5" /> View Folder
                            </a>
                          ) : (
                            <span className="flex items-center gap-1 px-2.5 py-1.5 border border-gray-100 text-gray-300 rounded-lg text-xs">
                              <FolderOpen className="w-3.5 h-3.5" /> No Folder
                            </span>
                          )}
                          <button onClick={() => setRemarksCase(case_)} className="relative flex items-center gap-1 px-2.5 py-1.5 border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors text-xs font-medium">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {remarksCount > 0 ? remarksCount : 'Remarks'}
                            {unread > 0 && <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-[#8d1436] text-white rounded-full text-[8px] flex items-center justify-center font-bold">{unread}</span>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && <div className="text-center py-12"><p className="text-gray-500 text-sm">No cases found.</p></div>}
        </div>
      </div>

      <UnifiedRemarksModal isOpen={!!remarksCase} onClose={() => setRemarksCase(null)} item={remarksCase} currentRole="admin" onAddRemark={handleAddRemark} onMarkResolved={handleMarkResolved} onMarkRead={handleMarkRead} onAddReply={handleAddReply} />
    </div>
  );
}
