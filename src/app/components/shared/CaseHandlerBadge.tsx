import { Calendar, Clock, Mail } from 'lucide-react';

interface CaseHandlerBadgeProps {
  name?: string;
  email?: string;
  role?: string;
  dateText?: string;
}

/**
 * Unified Case Handler attribution card rendered consistently in the header of
 * Applicant, Case Handler, and Admin case cards.
 */
export function CaseHandlerBadge({ name, email, role, dateText }: CaseHandlerBadgeProps) {
  const isAssigned = Boolean(name && name !== 'Unassigned');
  const initials = isAssigned
    ? name!
        .split(' ')
        .map(part => part[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '';

  return (
    <div className="flex flex-col items-end ml-6 flex-shrink-0">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
        Case Handler
      </span>
      {isAssigned ? (
        <div className="flex items-center gap-2.5 bg-white/95 border border-gray-200 rounded-xl px-3 py-2 shadow-2xs">
          <div className="w-8 h-8 rounded-full bg-[#8d1436] text-white flex items-center justify-center text-[11px] font-bold flex-shrink-0 shadow-xs">
            {initials || 'CH'}
          </div>
          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-xs font-bold text-gray-900 truncate max-w-[165px]">{name}</p>
              {role && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 whitespace-nowrap">
                  {role}
                </span>
              )}
            </div>
            {email && (
              <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5 truncate max-w-[205px]">
                <Mail className="w-3 h-3 text-gray-400 flex-shrink-0" />
                <span className="truncate">{email}</span>
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
          <Clock className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
          <span className="text-xs font-bold text-amber-800">Awaiting Assignment</span>
        </div>
      )}
      {dateText && (
        <p className="text-[11px] text-gray-400 mt-1.5 flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {dateText}
        </p>
      )}
    </div>
  );
}

