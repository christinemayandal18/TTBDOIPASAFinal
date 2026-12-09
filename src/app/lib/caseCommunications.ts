import { supabase } from './supabase';
import type { UnifiedRemark, UnifiedRemarkReply } from '../components/modals/UnifiedRemarksModal';

export interface LiveResponseReply {
  id: string;
  author: 'handler' | 'applicant';
  authorName?: string;
  text: string;
  date: string;
  attachmentName?: string;
}

export interface LiveResponseRequest {
  id: string;
  message: string;
  attachmentName?: string;
  requestDate: string;
  status: 'pending' | 'active' | 'closed';
  thread?: LiveResponseReply[];
}

/** Resolves the authenticated user's display name and ID for thread/remark attribution. */
async function getCurrentActor(): Promise<{ id: string; name: string } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: prof } = await supabase
    .from('profiles')
    .select('full_name, first_name, last_name, email')
    .eq('id', user.id)
    .maybeSingle();
  const name =
    (prof?.full_name || '').trim() ||
    `${prof?.first_name || ''} ${prof?.last_name || ''}`.trim() ||
    prof?.email?.split('@')[0] ||
    user.email?.split('@')[0] ||
    'User';
  return { id: user.id, name };
}

/**
 * Loads Applicant <-> Case Handler response threads for a batch of ip_cases IDs.
 * Groups reply rows under their parent response request row.
 */
export async function fetchResponseThreadsForCases(
  caseDbIds: string[]
): Promise<Record<string, LiveResponseRequest[]>> {
  const unique = Array.from(new Set(caseDbIds.filter(Boolean)));
  if (unique.length === 0) return {};

  try {
    const { data, error } = await supabase
      .from('case_threads')
      .select('id, case_id, parent_id, sender_id, sender_role, sender_name, message, file_name, thread_status, created_at')
      .in('case_id', unique)
      .order('created_at', { ascending: true });

    if (error || !data) return {};

    const rootsByCase: Record<string, Record<string, LiveResponseRequest>> = {};
    const orderedIdsByCase: Record<string, string[]> = {};

    // First pass: root requests (parent_id IS NULL)
    data.forEach(row => {
      if (row.parent_id) return;
      if (!rootsByCase[row.case_id]) {
        rootsByCase[row.case_id] = {};
        orderedIdsByCase[row.case_id] = [];
      }
      const status: 'pending' | 'active' | 'closed' =
        row.thread_status === 'closed'
          ? 'closed'
          : row.thread_status === 'active'
          ? 'active'
          : 'pending';
      rootsByCase[row.case_id][row.id] = {
        id: row.id,
        message: row.message || '',
        attachmentName: row.file_name || undefined,
        requestDate: row.created_at || new Date().toISOString(),
        status,
        thread: [],
      };
      orderedIdsByCase[row.case_id].push(row.id);
    });

    // Second pass: replies attached to parent thread
    data.forEach(row => {
      if (!row.parent_id) return;
      const root = rootsByCase[row.case_id]?.[row.parent_id];
      if (!root) return;
      root.thread = root.thread || [];
      root.thread.push({
        id: row.id,
        author: row.sender_role === 'applicant' ? 'applicant' : 'handler',
        authorName: row.sender_name || undefined,
        text: row.message || '',
        date: row.created_at || new Date().toISOString(),
        attachmentName: row.file_name || undefined,
      });
    });

    const result: Record<string, LiveResponseRequest[]> = {};
    Object.keys(orderedIdsByCase).forEach(cid => {
      result[cid] = orderedIdsByCase[cid].map(rid => rootsByCase[cid][rid]);
    });
    return result;
  } catch (err) {
    console.warn('Response threads load notice:', err);
    return {};
  }
}

/** Creates a new response request thread initiated by the Case Handler. */
export async function createResponseRequest(
  caseDbId: string,
  message: string,
  attachmentName?: string
): Promise<LiveResponseRequest | null> {
  const actor = await getCurrentActor();
  if (!actor || !caseDbId) return null;

  const { data, error } = await supabase
    .from('case_threads')
    .insert({
      case_id: caseDbId,
      parent_id: null,
      sender_id: actor.id,
      sender_role: 'handler',
      sender_name: actor.name,
      message,
      file_name: attachmentName || null,
      thread_status: 'pending',
    })
    .select('id, message, file_name, thread_status, created_at')
    .single();

  if (error || !data) {
    console.warn('Create response request error:', error);
    return null;
  }

  return {
    id: data.id,
    message: data.message,
    attachmentName: data.file_name || undefined,
    requestDate: data.created_at || new Date().toISOString(),
    status: 'pending',
    thread: [],
  };
}

/** Appends a reply from either the Applicant or Case Handler to an existing response thread. */
export async function replyToResponseThread(
  caseDbId: string,
  rootThreadId: string,
  authorRole: 'applicant' | 'handler',
  text: string,
  attachmentName?: string
): Promise<LiveResponseReply | null> {
  const actor = await getCurrentActor();
  if (!actor || !caseDbId || !rootThreadId) return null;

  const { data, error } = await supabase
    .from('case_threads')
    .insert({
      case_id: caseDbId,
      parent_id: rootThreadId,
      sender_id: actor.id,
      sender_role: authorRole,
      sender_name: actor.name,
      message: text,
      file_name: attachmentName || null,
      thread_status: 'active',
    })
    .select('id, sender_role, sender_name, message, file_name, created_at')
    .single();

  if (error || !data) {
    console.warn('Reply to response thread error:', error);
    return null;
  }

  // Mark root thread as active once conversation continues
  await supabase
    .from('case_threads')
    .update({ thread_status: 'active' })
    .eq('id', rootThreadId);

  return {
    id: data.id,
    author: authorRole,
    authorName: data.sender_name || actor.name,
    text: data.message,
    date: data.created_at || new Date().toISOString(),
    attachmentName: data.file_name || undefined,
  };
}

/** Closes a response thread so no further replies are requested. */
export async function closeResponseThread(rootThreadId: string): Promise<boolean> {
  if (!rootThreadId) return false;
  const { error } = await supabase
    .from('case_threads')
    .update({ thread_status: 'closed' })
    .eq('id', rootThreadId);
  return !error;
}

/**
 * Loads internal Admin/OIC <-> Case Handler comments for a batch of ip_cases IDs.
 * Protected by RLS so applicants never receive internal staff comments.
 */
export async function fetchRemarksForCases(
  caseDbIds: string[]
): Promise<Record<string, UnifiedRemark[]>> {
  const unique = Array.from(new Set(caseDbIds.filter(Boolean)));
  if (unique.length === 0) return {};

  try {
    const { data, error } = await supabase
      .from('case_remarks')
      .select('id, case_id, parent_id, author_id, author_name, author_role, text, is_read, is_resolved, attachment_name, attachment_url, created_at')
      .in('case_id', unique)
      .order('created_at', { ascending: true });

    if (error || !data) return {};

    const rootsByCase: Record<string, Record<string, UnifiedRemark>> = {};
    const orderedIdsByCase: Record<string, string[]> = {};

    data.forEach(row => {
      if (row.parent_id) return;
      if (!rootsByCase[row.case_id]) {
        rootsByCase[row.case_id] = {};
        orderedIdsByCase[row.case_id] = [];
      }
      rootsByCase[row.case_id][row.id] = {
        id: row.id,
        author: row.author_name || (row.author_role === 'admin' ? 'Admin' : 'Case Handler'),
        role: row.author_role === 'admin' ? 'admin' : 'handler',
        text: row.text || '',
        date: row.created_at || new Date().toISOString(),
        read: Boolean(row.is_read),
        resolved: Boolean(row.is_resolved),
        replies: [],
        attachmentName: row.attachment_name || undefined,
        fileUrl: row.attachment_url || undefined,
      };
      orderedIdsByCase[row.case_id].push(row.id);
    });

    data.forEach(row => {
      if (!row.parent_id) return;
      const root = rootsByCase[row.case_id]?.[row.parent_id];
      if (!root) return;
      root.replies = root.replies || [];
      root.replies.push({
        id: row.id,
        author: row.author_name || (row.author_role === 'admin' ? 'Admin' : 'Case Handler'),
        role: row.author_role === 'admin' ? 'admin' : 'handler',
        text: row.text || '',
        date: row.created_at || new Date().toISOString(),
        attachmentName: row.attachment_name || undefined,
        fileUrl: row.attachment_url || undefined,
      });
    });

    const result: Record<string, UnifiedRemark[]> = {};
    Object.keys(orderedIdsByCase).forEach(cid => {
      result[cid] = orderedIdsByCase[cid].map(rid => rootsByCase[cid][rid]);
    });
    return result;
  } catch (err) {
    console.warn('Case remarks load notice:', err);
    return {};
  }
}

/** Creates a top-level internal comment in public.case_remarks. */
export async function createCaseRemark(
  caseDbId: string,
  role: 'admin' | 'handler',
  text: string,
  attachmentName?: string
): Promise<UnifiedRemark | null> {
  const actor = await getCurrentActor();
  if (!actor || !caseDbId) return null;

  const { data, error } = await supabase
    .from('case_remarks')
    .insert({
      case_id: caseDbId,
      parent_id: null,
      author_id: actor.id,
      author_name: actor.name,
      author_role: role,
      text,
      is_read: false,
      is_resolved: false,
      attachment_name: attachmentName || null,
    })
    .select('id, author_name, author_role, text, is_read, is_resolved, attachment_name, created_at')
    .single();

  if (error || !data) {
    console.warn('Create case remark error:', error);
    return null;
  }

  return {
    id: data.id,
    author: data.author_name,
    role: data.author_role === 'admin' ? 'admin' : 'handler',
    text: data.text,
    date: data.created_at || new Date().toISOString(),
    read: Boolean(data.is_read),
    resolved: Boolean(data.is_resolved),
    replies: [],
    attachmentName: data.attachment_name || undefined,
  };
}

/** Appends a reply to an existing internal remark thread. */
export async function replyToCaseRemark(
  caseDbId: string,
  parentRemarkId: string,
  role: 'admin' | 'handler',
  text: string,
  attachmentName?: string
): Promise<UnifiedRemarkReply | null> {
  const actor = await getCurrentActor();
  if (!actor || !caseDbId || !parentRemarkId) return null;

  const { data, error } = await supabase
    .from('case_remarks')
    .insert({
      case_id: caseDbId,
      parent_id: parentRemarkId,
      author_id: actor.id,
      author_name: actor.name,
      author_role: role,
      text,
      is_read: false,
      is_resolved: false,
      attachment_name: attachmentName || null,
    })
    .select('id, author_name, author_role, text, attachment_name, created_at')
    .single();

  if (error || !data) {
    console.warn('Reply case remark error:', error);
    return null;
  }

  return {
    id: data.id,
    author: data.author_name,
    role: data.author_role === 'admin' ? 'admin' : 'handler',
    text: data.text,
    date: data.created_at || new Date().toISOString(),
    attachmentName: data.attachment_name || undefined,
  };
}

/** Marks an internal remark as read in Supabase. */
export async function markCaseRemarkRead(remarkId: string): Promise<void> {
  if (!remarkId || remarkId.startsWith('rmk-')) return;
  await supabase.from('case_remarks').update({ is_read: true }).eq('id', remarkId);
}

/** Marks an internal remark as resolved in Supabase. */
export async function markCaseRemarkResolved(remarkId: string): Promise<void> {
  if (!remarkId || remarkId.startsWith('rmk-')) return;
  await supabase.from('case_remarks').update({ is_resolved: true, is_read: true }).eq('id', remarkId);
}

