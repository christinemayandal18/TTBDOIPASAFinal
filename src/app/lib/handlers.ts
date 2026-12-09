import { supabase } from './supabase';

export interface SystemCaseHandler {
  id: string;
  name: string;
  email: string;
  position: string;
  activeCases: number;
  specializations: string[];
}

/**
 * Fetches all active case handlers registered in the system along with their
 * live active case counts from public.ip_cases.
 */
export async function fetchSystemCaseHandlers(): Promise<SystemCaseHandler[]> {
  try {
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, full_name, first_name, last_name, email, position, role, base_role, status')
      .eq('status', 'active')
      .or('role.eq.handler,base_role.eq.case_handler,base_role.eq.handler')
      .order('full_name', { ascending: true });

    if (error || !profiles) {
      return [];
    }

    const { data: activeCases } = await supabase
      .from('ip_cases')
      .select('assigned_handler_id, ip_type, current_stage, status')
      .not('assigned_handler_id', 'is', null);

    const countMap: Record<string, number> = {};
    const specMap: Record<string, Set<string>> = {};

    (activeCases || []).forEach(c => {
      if (!c.assigned_handler_id) return;
      const isComplete =
        c.current_stage === 'Complete' ||
        c.current_stage === 'Completed' ||
        c.status === 'Granted' ||
        c.status === 'Registered';
      if (!isComplete) {
        countMap[c.assigned_handler_id] = (countMap[c.assigned_handler_id] || 0) + 1;
      }
      if (c.ip_type) {
        if (!specMap[c.assigned_handler_id]) specMap[c.assigned_handler_id] = new Set<string>();
        specMap[c.assigned_handler_id].add(c.ip_type);
      }
    });

    return profiles
      .map(p => {
        const displayName =
          (p.full_name || '').trim() ||
          `${p.first_name || ''} ${p.last_name || ''}`.trim() ||
          p.email?.split('@')[0] ||
          'Case Handler';
        return {
          id: p.id,
          name: displayName,
          email: p.email || '',
          position: p.position || 'Case Handler',
          activeCases: countMap[p.id] || 0,
          specializations: specMap[p.id] ? Array.from(specMap[p.id]) : [],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    console.warn('Unable to load system case handlers:', err);
    return [];
  }
}

/**
 * Resolves a lookup map of profile IDs to display names and metadata.
 */
export async function fetchHandlerNameMap(ids: string[]): Promise<Record<string, { name: string; email: string; position: string }>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return {};
  try {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, first_name, last_name, email, position')
      .in('id', uniqueIds);
    const map: Record<string, { name: string; email: string; position: string }> = {};
    (data || []).forEach(p => {
      const name =
        (p.full_name || '').trim() ||
        `${p.first_name || ''} ${p.last_name || ''}`.trim() ||
        p.email?.split('@')[0] ||
        'Case Handler';
      map[p.id] = {
        name,
        email: p.email || '',
        position: p.position || 'Case Handler',
      };
    });
    return map;
  } catch {
    return {};
  }
}

