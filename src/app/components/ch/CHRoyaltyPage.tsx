import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { Users, Award, TrendingUp } from 'lucide-react';
import CaseHandlerNav from './CaseHandlerNav';

interface Inventor {
  id: string;
  name: string;
  position: string;
  college: string;
  department: string;
  email: string;
  royaltyShare: number;
}

interface RoyaltyProject {
  id: string;
  applicationNo: string;
  title: string;
  ipType: string;
  projectCode: string;
  dateDisclosed: string;
  status: string;
  inventors: Inventor[];
}

const IP_BADGE: Record<string, string> = {
  Patent: 'bg-blue-100 text-blue-800',
  'Utility Model': 'bg-purple-100 text-purple-800',
  'Industrial Design': 'bg-indigo-100 text-indigo-800',
  Trademark: 'bg-green-100 text-green-800',
  Copyright: 'bg-yellow-100 text-yellow-800',
};

export default function CHRoyaltyPage() {
  const [projects, setProjects] = useState<RoyaltyProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadAssignedProjects() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setProjects([]);
          return;
        }

        const { data: cases } = await supabase
          .from('ip_cases')
          .select('id, ttbdo_app_no, ipophl_app_no, title, ip_type, status, created_at')
          .eq('assigned_handler_id', user.id);

        if (cases && cases.length > 0) {
          const caseIds = cases.map(c => c.id);
          const { data: disclosures } = await supabase
            .from('disclosures')
            .select('case_id, form_data')
            .in('case_id', caseIds);

          const discMap = new Map<string, any>();
          if (disclosures) {
            disclosures.forEach(d => discMap.set(d.case_id, d.form_data));
          }

          const mapped: RoyaltyProject[] = cases.map(c => {
            const formData = discMap.get(c.id);
            const inventorsList: Inventor[] = [];

            if (formData?.inventors && Array.isArray(formData.inventors)) {
              formData.inventors.forEach((inv: any, idx: number) => {
                inventorsList.push({
                  id: `inv-${idx}`,
                  name: inv.name || 'Co-Inventor',
                  position: inv.position || 'Researcher',
                  college: inv.college || 'UPLB',
                  department: inv.department || '',
                  email: inv.email || '',
                  royaltyShare: Number(inv.royaltyShare) || 0,
                });
              });
            }

            return {
              id: c.id,
              applicationNo: c.ipophl_app_no || c.ttbdo_app_no || c.id.slice(0, 8),
              title: c.title,
              ipType: c.ip_type || 'Patent',
              projectCode: c.ttbdo_app_no || 'UPLB-IP',
              dateDisclosed: c.created_at ? c.created_at.split('T')[0] : '2026-01-01',
              status: c.status || 'Active',
              inventors: inventorsList,
            };
          });

          setProjects(mapped);
        } else {
          setProjects([]);
        }
      } catch (err) {
        console.warn('Royalty projects load notice:', err);
      } finally {
        setLoading(false);
      }
    }

    loadAssignedProjects();
  }, []);

  const totalInventors = projects.reduce((sum, p) => sum + p.inventors.length, 0);
  const avgRoyaltyPerProject = projects.length > 0
    ? (projects.reduce((sum, p) => sum + p.inventors.reduce((s, inv) => s + inv.royaltyShare, 0), 0) / projects.length).toFixed(0)
    : 0;

  return (
    <div className="min-h-screen bg-gray-50 flex pt-14">
      <CaseHandlerNav />
      <div className="flex-1 min-w-0 max-w-[1400px] p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold mb-1 text-gray-900">Projects & Royalty</h1>
          <p className="text-gray-600 text-sm">IP projects handled by you, with inventor details and royalty distributions</p>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#8d1436]/10 rounded-lg flex items-center justify-center">
                <Award className="w-6 h-6 text-[#8d1436]" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Assigned Projects</h3>
                <p className="text-2xl font-black text-gray-900 mt-0.5">{projects.length}</p>
              </div>
            </div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center">
                <Users className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Total Inventors</h3>
                <p className="text-2xl font-black text-gray-900 mt-0.5">{totalInventors}</p>
              </div>
            </div>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-emerald-50 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Avg. Royalty Allocated</h3>
                <p className="text-2xl font-black text-gray-900 mt-0.5">{avgRoyaltyPerProject}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Projects list */}
        {projects.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center text-gray-400">
            <Award className="w-12 h-12 mx-auto mb-3 text-gray-300 stroke-1" />
            <h3 className="text-base font-bold text-gray-800">No Projects Handled Yet</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
              IP projects and inventor royalty share breakdowns will appear here once cases are assigned to your portfolio.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {projects.map((project) => (
              <div key={project.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="bg-gradient-to-r from-gray-50 to-white p-6 border-b border-gray-200">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div>
                      <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <h2 className="text-lg font-bold text-gray-900">{project.title}</h2>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${IP_BADGE[project.ipType] || 'bg-gray-100 text-gray-800'}`}>
                          {project.ipType}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-500 flex-wrap">
                        <span>Case / App No: <span className="font-mono font-semibold text-gray-800">{project.applicationNo}</span></span>
                        <span>·</span>
                        <span>Date Disclosed: <span className="font-medium text-gray-700">{project.dateDisclosed}</span></span>
                        <span>·</span>
                        <span>Status: <span className="font-semibold text-emerald-700">{project.status}</span></span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#8d1436]" />
                    Inventors & Royalty Distribution
                  </h4>

                  {project.inventors.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No co-inventors specified in disclosure submission.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-3 font-semibold text-gray-600">Inventor Name</th>
                            <th className="px-4 py-3 font-semibold text-gray-600">Position / Affiliation</th>
                            <th className="px-4 py-3 font-semibold text-gray-600">College & Unit</th>
                            <th className="px-4 py-3 font-semibold text-gray-600">Email</th>
                            <th className="px-4 py-3 font-semibold text-gray-600 text-right">Royalty Share</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {project.inventors.map((inv) => (
                            <tr key={inv.id} className="hover:bg-gray-50">
                              <td className="px-4 py-3 font-semibold text-gray-900">{inv.name}</td>
                              <td className="px-4 py-3 text-gray-600">{inv.position}</td>
                              <td className="px-4 py-3 text-gray-600">{inv.college} {inv.department ? `· ${inv.department}` : ''}</td>
                              <td className="px-4 py-3 font-mono text-gray-500">{inv.email}</td>
                              <td className="px-4 py-3 text-right font-bold text-[#8d1436]">{inv.royaltyShare}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
