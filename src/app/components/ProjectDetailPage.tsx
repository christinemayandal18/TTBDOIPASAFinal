import { useParams, useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import UserNav from './UserNav';
import { useDatabase } from '../context/DatabaseContext';
import { UnifiedApplicantCaseDetail } from './applicant/UnifiedApplicantCaseDetail';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { applications } = useDatabase();

  const app = applications.find(a => a.id === id || a.projectCode === id);

  if (!app) {
    return (
      <div className="min-h-screen bg-gray-50 flex pt-14">
        <UserNav />
        <div className="max-w-[900px] flex-1 min-w-0 p-8 text-center">
          <p className="text-gray-500">Application not found.</p>
          <button onClick={() => navigate('/applicant/applications')} className="mt-4 text-[#8d1436] text-sm font-medium underline">
            Back to My Applications
          </button>
        </div>
      </div>
    );
  }

  const isPros = Boolean(app.prosecutionStep && app.prosecutionStep > 0);

  return (
    <div className="min-h-screen bg-gray-50 flex pt-14">
      <UserNav />
      <div className="max-w-[1100px] flex-1 min-w-0 p-8">
        <button
          onClick={() => navigate('/applicant/applications')}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors mb-6 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          Back to Applications
        </button>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <UnifiedApplicantCaseDetail
            app={{
              id: app.id,
              ttbdoAppNo: app.projectCode || app.id,
              title: app.title,
              ipType: app.ipType as any,
              stage: isPros ? 'prosecution' : 'pre-protection',
              submittedDate: app.dateDisclosed,
              college: app.college,
              department: app.department,
              primaryInventor: app.inventorName,
              handler: app.caseHandler?.name,
              handlerEmail: app.caseHandler?.email,
              currentStep: app.preProtectionStep || 1,
              blocked: app.preProtectionBlocked,
              currentProsStage: app.prosecutionStep || 0,
            }}
          />
        </div>
      </div>
    </div>
  );
}
