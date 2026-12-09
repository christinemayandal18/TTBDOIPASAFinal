import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '../lib/supabase';

export interface Inventor {
  id: string;
  name: string;
  email: string;
  college: string;
  department: string;
  position: string;
  royaltyShare: number;
}

export interface CaseHandlerInfo {
  name: string;
  email: string;
}

export interface Milestone {
  phase: 1 | 2;
  stepIndex: number; // 1-indexed
  completedDate?: string;
  startedDate?: string;
}

export interface Application {
  id: string;
  dateDisclosed: string;
  publicDisclosureDate?: string;
  title: string;
  ipType: string;
  inventorName: string;
  college: string;
  department: string;
  inventors?: Inventor[];
  projectCode?: string;
  status?: string;
  // Progress tracking
  caseHandler?: CaseHandlerInfo;
  preProtectionStep?: number; // current active step (1-indexed); steps before it = accomplished
  preProtectionBlocked?: boolean; // true = current step is in negative "returned by OC" state
  prosecutionStep?: number; // current active prosecution step (1-indexed); 0 = not yet filed
  prosecutionType?: 'patent' | 'patent-to-um' | 'utility-model' | 'trademark' | 'copyright' | 'industrial-design';
  milestones?: Milestone[];
}

interface DatabaseContextType {
  applications: Application[];
  addApplication: (app: Omit<Application, 'id'>) => void;
  removeApplication: (id: string) => void;
  refreshApplications: () => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [applications, setApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const syncFromSupabase = async () => {
    try {
      const { data } = await supabase
        .from('ip_cases')
        .select('*')
        .order('created_at', { ascending: false });

      if (data && data.length > 0) {
        const liveApps: Application[] = data.map(c => ({
          id: c.ttbdo_app_no || c.id,
          dateDisclosed: c.created_at ? c.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
          title: c.title,
          ipType: c.ip_type,
          inventorName: 'UPLB Researcher',
          college: 'University of the Philippines Los Baños',
          department: 'TTBDO Registered Case',
          status: c.status || 'Active',
          projectCode: c.ttbdo_app_no,
          preProtectionStep: c.current_stage === 'Pre-Protection' ? 2 : 6,
          prosecutionStep: c.current_stage === 'Prosecution' ? 1 : 0,
          prosecutionType: (c.ip_type.toLowerCase().includes('model')
            ? 'utility-model'
            : c.ip_type.toLowerCase().includes('trademark')
              ? 'trademark'
              : 'patent') as any,
        }));
        setApplications(liveApps);
      } else {
        setApplications([]);
      }
    } catch (e) {
      console.warn('Supabase sync notice:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    syncFromSupabase();
  }, []);

  const addApplication = async (app: Omit<Application, 'id'>) => {
    const ttbdoNo = app.projectCode || `TTBDO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const newApp: Application = {
      ...app,
      id: ttbdoNo,
      projectCode: ttbdoNo,
    };
    setApplications(prev => [newApp, ...prev.filter(a => a.id !== ttbdoNo)]);

    // Only insert if not already persisted with an explicit projectCode
    if (!app.projectCode) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        await supabase.from('ip_cases').insert({
          ttbdo_app_no: ttbdoNo,
          title: app.title,
          ip_type: app.ipType,
          current_stage: app.prosecutionStep && app.prosecutionStep > 0 ? 'Prosecution' : 'Pre-Protection',
          status: app.status || 'Active',
          applicant_id: user?.id || null,
          assigned_handler_id: null,
          due_date: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        });
      } catch (err) {
        console.warn('Realtime Supabase insert notice:', err);
      }
    }
  };

  /** Removes a case from the local context queue without deleting the underlying database record. */
  const removeApplication = (id: string) => {
    setApplications(prev => prev.filter(app => app.id !== id));
  };

  return (
    <DatabaseContext.Provider value={{ applications, addApplication, removeApplication, refreshApplications: syncFromSupabase }}>
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase() {
  const context = useContext(DatabaseContext);
  if (context === undefined) {
    throw new Error('useDatabase must be used within a DatabaseProvider');
  }
  return context;
}
