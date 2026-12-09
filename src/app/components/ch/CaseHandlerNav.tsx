import { supabase } from '../../lib/supabase';
import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Menu, Home, Briefcase, FileCheck, MoreVertical, Lock, LogOut, CheckSquare, Shield } from 'lucide-react';
import NotificationBell from '../NotificationBell';
import uplbLogo from '@/imports/image-1.png';
import ttbdoLogo from '@/imports/TTBDO-logo-scaled.png';

const SIDEBAR_W = 220;
const TOP_H = 56;

const navItems = [
  { path: '/handler/home', label: 'Home', icon: Home },
  { path: '/handler/pre-protection', label: 'Pre-Protection', icon: Briefcase },
  { path: '/handler/prosecution', label: 'Prosecution', icon: FileCheck },
  { path: '/handler/complete', label: 'Completed Cases', icon: CheckSquare },
  { path: '/handler/all-cases', label: 'All Cases', icon: FileCheck },

];

interface SettingsDropdownProps { onClose: () => void; name: string; }

function SettingsDropdown({ onClose, name }: SettingsDropdownProps) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div ref={ref} className="absolute right-0 top-full mt-1 w-52 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-[#fdf0f3] hover:text-[#8d1436] transition-colors" onClick={() => { navigate('/handler/settings'); onClose(); }}>
        <Lock className="w-4 h-4 flex-shrink-0" /> Account Settings
      </button>
      <div className="border-t border-gray-100 my-1" />
      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors" onClick={() => { navigate('/login'); onClose(); }}>
        <LogOut className="w-4 h-4 flex-shrink-0" /> Log out
      </button>
    </div>
  );
}

export default function CaseHandlerNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<boolean>(() => {
    try { return localStorage.getItem('ipasa_ch_sidebar') === 'open'; }
    catch { return false; }
  });
  const sidebarRef = useRef<HTMLElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sidebarRef.current?.contains(target) || toggleBtnRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick, true);
    return () => document.removeEventListener('mousedown', handleOutsideClick, true);
  }, [open]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chName, setChName] = useState('Case Handler');
  const [chPosition, setChPosition] = useState('Senior Case Handler');
  const [isOIC, setIsOIC] = useState(false);

  useEffect(() => {
    async function initUserAndOic() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
          if (prof) {
            setChName(prof.full_name || prof.email.split('@')[0]);
            setChPosition(prof.position || 'Case Handler');
          }
          const { data: oicActive } = await supabase.rpc('fn_is_active_oic', { user_uuid: user.id });
          if (oicActive) {
            setIsOIC(true);
          }
        }
      } catch (err) {
        console.warn('OIC check notice:', err);
      }
    }
    initUserAndOic();
  }, []);

  const initials = chName.split(' ').map((n: string) => n[0]).slice(0, 2).join('');
  const isAdminSwitched = (() => { try { return localStorage.getItem('ipasa_user_type') === 'admin'; } catch { return false; } })();
  const showAdminToggle = isOIC || isAdminSwitched;
  const oicEnd = (() => { try { return localStorage.getItem('ipasa_oic_end') || ''; } catch { return ''; } })();

  const handleSwitchToAdminMode = async () => {
    try {
      localStorage.setItem('ipasa_role_mode', 'admin');
      if (isOIC) {
        localStorage.setItem('ipasa_user_type', 'oic');
      } else {
        localStorage.removeItem('ipasa_user_type');
      }
      await supabase.rpc('set_active_role', { new_role: 'admin' });
    } catch { }
    navigate('/admin/home');
  };

  useEffect(() => {
    try { localStorage.setItem('ipasa_ch_sidebar', open ? 'open' : 'closed'); }
    catch { }
  }, [open]);

  return (
    <>
      {/* Top bar */}
      <header className="fixed top-0 left-0 right-0 bg-white border-b border-gray-200 shadow-sm z-50 flex items-center gap-3 px-4" style={{ height: TOP_H }}>
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#8d1436]" />

        <button ref={toggleBtnRef} onClick={() => setOpen(v => !v)} className="w-9 h-9 flex items-center justify-center rounded-lg text-gray-600 hover:bg-[#fdf0f3] hover:text-[#8d1436] transition-colors flex-shrink-0" aria-label="Toggle sidebar">
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5">
          <img src={uplbLogo} alt="UPLB" className="h-8 w-auto object-contain flex-shrink-0 max-w-[160px]" />
          <img src={ttbdoLogo} alt="TTBDO" className="h-8 w-auto object-contain flex-shrink-0 max-w-[160px]" />
        </div>

        {/* Center / Right controls */}
        <div className="ml-auto flex items-center gap-3">
          {/* Mode switch toggle for OIC / Admin-switched handlers */}
          {showAdminToggle && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
              <Shield className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <div className="text-left hidden sm:block">
                <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wide">
                  {isOIC ? 'Acting OIC' : 'Admin Mode'}
                </p>
                {isOIC && oicEnd && (
                  <p className="text-[9px] text-amber-600">Until {oicEnd}</p>
                )}
              </div>
              <button
                onClick={handleSwitchToAdminMode}
                className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#8d1436] text-white hover:bg-[#7a1130] transition-colors"
              >
                Switch to Admin
              </button>
            </div>
          )}

          <NotificationBell />

              {/* User profile dropdown trigger */}
              <div className="relative">
                <button
                  onClick={() => setSettingsOpen(v => !v)}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-[#8d1436] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {initials || 'CH'}
                  </div>
                  <div className="text-left hidden sm:block">
                    <p className="text-xs font-semibold text-gray-800 leading-tight truncate max-w-[120px]">{chName}</p>
                    <p className="text-[10px] text-gray-500 leading-tight">{chPosition}</p>
                  </div>
                  <MoreVertical className="w-4 h-4 text-gray-400" />
                </button>
                {settingsOpen && <SettingsDropdown onClose={() => setSettingsOpen(false)} name={chName} />}
              </div>
            </div>
          </header>

          {/* Sidebar navigation */}
          <aside
            ref={sidebarRef}
            className={`fixed top-0 left-0 bottom-0 bg-white border-r border-gray-200 z-40 transition-transform duration-200 ease-in-out flex flex-col shadow-lg ${open ? 'translate-x-0' : '-translate-x-full'
              }`}
            style={{ width: SIDEBAR_W, paddingTop: TOP_H }}
          >
            <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                const active = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active
                        ? 'bg-[#fdf0f3] text-[#8d1436] font-semibold'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                  >
                    <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-[#8d1436]' : 'text-gray-500'}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            <div className="p-3 border-t border-gray-100">
              <button
                onClick={() => { navigate('/login'); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4 flex-shrink-0" /> Sign Out
              </button>
            </div>
          </aside>

          {/* Overlay backdrop on mobile */}
          {open && (
            <div
              className="fixed inset-0 bg-black/20 z-30 sm:hidden"
              onClick={() => setOpen(false)}
            />
          )}
        </>
        );
}
