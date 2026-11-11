import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router';
import { Camera, Lock, LogOut, User, Save, Eye, EyeOff, CheckCircle, AlertCircle, Building, Briefcase } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AdminNav from './admin/AdminNav';
import CaseHandlerNav from './ch/CaseHandlerNav';
import ApplicantNav from './applicant/ApplicantNav';

type Tab = 'profile' | 'password';

export default function SettingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isHandler = location.pathname.startsWith('/handler');
  const isApplicant = location.pathname.startsWith('/applicant');
  const Nav = isApplicant ? ApplicantNav : isHandler ? CaseHandlerNav : AdminNav;

  const [tab, setTab] = useState<Tab>(() => searchParams.get('tab') === 'password' ? 'password' : 'profile');
  const [name, setName] = useState(() => {
    try {
      return isApplicant ? (localStorage.getItem('app_name') || '') : isHandler ? (localStorage.getItem('ch_name') || '') : (localStorage.getItem('admin_name') || '');
    } catch { return ''; }
  });
  const [email, setEmail] = useState(() => {
    try {
      return isApplicant ? (localStorage.getItem('app_email') || '') : isHandler ? (localStorage.getItem('ch_email') || '') : (localStorage.getItem('admin_email') || '');
    } catch { return ''; }
  });
  const [position, setPosition] = useState('');
  const [department, setDepartment] = useState('');
  const [college, setCollege] = useState('');
  const [role, setRole] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);
  const [loadingUser, setLoadingUser] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Password tab
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwSaved, setPwSaved] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  // Fetch real user from Supabase
  useEffect(() => {
    async function loadUserProfile() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          setEmail(user.email || '');
          const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
          if (profile) {
            setName(profile.full_name || `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || user.email?.split('@')[0] || '');
            setPosition(profile.position || '');
            setDepartment(profile.department || '');
            setCollege(profile.college || profile.affiliation || '');
            setRole(profile.role || profile.base_role || '');
          } else {
            setName(user.email?.split('@')[0] || 'User');
          }
        }
      } catch (err) {
        console.warn('Load user profile notice:', err);
      } finally {
        setLoadingUser(false);
      }
    }
    loadUserProfile();
  }, []);

  const avatarColor = isApplicant ? '#ffb81c' : isHandler ? '#00563f' : '#8d1436';

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setPhotoUrl(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

    const handleSaveProfile = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('profiles').update({
            full_name: name.trim(),
            position: position.trim(),
            department: department.trim(),
            college: college.trim(),
          }).eq('id', user.id);

          if (isHandler) {
            try { localStorage.setItem('ch_name', name); } catch { }
          } else if (isApplicant) {
            try { localStorage.setItem('app_name', name); } catch { }
          } else {
            try { localStorage.setItem('admin_name', name); } catch { }
          }
        }
        setNameSaved(true);
        setTimeout(() => setNameSaved(false), 2500);
      } catch (err) {
        console.warn('Save profile error:', err);
      }
    };

      const handleSavePassword = useCallback(async () => {
        setPwError('');
        if (!currentPw) { setPwError('Current password is required.'); return; }
        if (newPw.length < 8) { setPwError('New password must be at least 8 characters.'); return; }
        if (newPw !== confirmPw) { setPwError('New passwords do not match.'); return; }

        setPwLoading(true);
        try {
          const { error } = await supabase.auth.updateUser({ password: newPw });
          if (error) {
            setPwError(error.message);
          } else {
            setPwSaved(true);
            setCurrentPw(''); setNewPw(''); setConfirmPw('');
            setTimeout(() => setPwSaved(false), 2500);
          }
        } catch (err: any) {
          setPwError(err.message || 'Could not update password.');
        } finally {
          setPwLoading(false);
        }
      }, [currentPw, newPw, confirmPw]);

      const handleLogout = async () => {
        try {
          await supabase.auth.signOut();
          localStorage.clear();
        } catch { }
        navigate('/login');
      };

      return (
        <div className="min-h-screen bg-gray-50 flex pt-14">
          <Nav />
          <div className="flex-1 flex flex-col items-center py-10 px-4">
            <div className="w-full max-w-xl">
              <h1 className="text-2xl font-bold text-gray-900 mb-1">Account Settings</h1>
              <p className="text-gray-500 text-sm mb-7">Manage your official university account details and credentials</p>

              {/* Tab bar */}
              <div className="flex border-b border-gray-200 mb-8 gap-6">
                {([
                  { key: 'profile', icon: User, label: 'Profile' },
                  { key: 'password', icon: Lock, label: 'Security & Password' },
                ] as const).map(({ key, icon: Icon, label }) => (
                  <button key={key} onClick={() => setTab(key)} className={`flex items-center gap-2 pb-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${tab === key ? 'border-[#8d1436] text-[#8d1436]' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                ))}
              </div>

              {/* Profile tab */}
              {tab === 'profile' && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
                  <div className="flex flex-col items-center mb-8">
                    <div className="relative mb-3">
                      <div className="w-24 h-24 rounded-full overflow-hidden flex items-center justify-center text-white text-3xl font-bold shadow-md" style={{ backgroundColor: avatarColor }}>
                        {photoUrl ? <img src={photoUrl} alt="Profile" className="w-full h-full object-cover" /> : (name ? name.charAt(0).toUpperCase() : 'U')}
                      </div>
                      <button onClick={() => fileInputRef.current?.click()} className="absolute bottom-0 right-0 w-8 h-8 bg-white border-2 rounded-full flex items-center justify-center shadow-sm hover:text-white transition-colors" style={{ borderColor: avatarColor, color: avatarColor }}>
                        <Camera className="w-4 h-4" />
                      </button>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                    </div>
                    <p className="text-xs text-gray-500">Official profile picture</p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
                      <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" placeholder="Your Full Name" />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Official UP Email Address</label>
                      <input type="email" value={email} readOnly className="w-full px-4 py-2.5 border border-gray-200 rounded-lg bg-gray-50 text-gray-600 text-sm cursor-not-allowed font-mono" />
                      <p className="text-[10px] text-gray-400 mt-1">Official @up.edu.ph account verified via Supabase Auth</p>
                    </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Position / Classification</label>
                          <input type="text" value={position} onChange={e => setPosition(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" placeholder="e.g. Student, Professor, Case Handler" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Assigned Role</label>
                          <input type="text" value={role ? role.toUpperCase() : 'APPLICANT'} readOnly className="w-full px-4 py-2.5 border border-gray-200 rounded-lg bg-gray-50 text-gray-600 text-sm font-semibold cursor-not-allowed uppercase" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">College / Unit</label>
                          <input type="text" value={college} onChange={e => setCollege(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" placeholder="e.g. CAFS, CEAT, CAS" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Department / Institute</label>
                          <input type="text" value={department} onChange={e => setDepartment(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436] text-sm" placeholder="e.g. Institute of Crop Science" />
                        </div>
                      </div>

                      <div className="pt-4 flex items-center justify-between border-t border-gray-100 mt-6">
                        <button onClick={handleSaveProfile} className="flex items-center gap-2 px-6 py-2.5 bg-[#8d1436] hover:bg-[#7a1130] text-white font-semibold rounded-xl text-sm transition-colors shadow-sm">
                          <Save className="w-4 h-4" /> Save Profile Changes
                        </button>
                        {nameSaved && (
                          <span className="flex items-center gap-1.5 text-xs text-green-700 font-semibold bg-green-50 border border-green-200 px-3 py-1.5 rounded-lg">
                            <CheckCircle className="w-4 h-4 text-green-600" /> Changes saved to Supabase!
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
          )}

                  {/* Password tab */}
                  {tab === 'password' && (
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
                          <h2 className="text-base font-bold text-gray-900 mb-1">Change Account Password</h2>
                          <p className="text-xs text-gray-500 mb-6">Choose a secure password of at least 8 characters</p>

                          {pwError && (
                            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-xs mb-4">
                              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {pwError}
                            </div>
                          )}

                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">Current Password</label>
                              <div className="relative">
                                  <input type={showCurrent ? 'text' : 'password'} value={currentPw} onChange={e => setCurrentPw(e.target.value)} placeholder="Enter current password" className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436]" />
                                  <button type="button" onClick={() => setShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                              </div>
                            </div>

                                  <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">New Password</label>
                                    <div className="relative">
                                      <input type={showNew ? 'text' : 'password'} value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="Minimum 8 characters" className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436]" />
                                      <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                        {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                      </button>
                                    </div>
                                  </div>

                                      <div>
                                        <label className="block text-xs font-semibold text-gray-700 mb-1">Confirm New Password</label>
                                        <div className="relative">
                                          <input type={showConfirm ? 'text' : 'password'} value={confirmPw} onChange={e => setConfirmPw(e.target.value)} placeholder="Repeat new password" className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#8d1436]/30 focus:border-[#8d1436]" />
                                          <button type="button" onClick={() => setShowConfirm(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                            {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                          </button>
                                        </div>
                                      </div>

                                        <div className="pt-4 flex items-center justify-between border-t border-gray-100 mt-6">
                                          <button onClick={handleSavePassword} disabled={pwLoading} className="flex items-center gap-2 px-6 py-2.5 bg-[#8d1436] hover:bg-[#7a1130] text-white font-semibold rounded-xl text-sm transition-colors shadow-sm disabled:opacity-50">
                                            <Save className="w-4 h-4" /> {pwLoading ? 'Updating...' : 'Update Password'}
                                          </button>
                                          {pwSaved && (
                                            <span className="flex items-center gap-1.5 text-xs text-green-700 font-semibold bg-green-50 border border-green-200 px-3 py-1.5 rounded-lg">
                                              <CheckCircle className="w-4 h-4 text-green-600" /> Password updated!
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {/* Logout section */}
                                    <div className="mt-8 pt-6 border-t border-gray-200 flex justify-end">
                                      <button onClick={handleLogout} className="flex items-center gap-2 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 px-4 py-2 rounded-lg transition-colors">
                                        <LogOut className="w-4 h-4" /> Sign out of account
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
}
