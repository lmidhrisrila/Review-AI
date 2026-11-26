import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { AppUser, AuthStatusResponse } from '../types/user';
import { SystematicReviewLogo } from './SystematicReviewLogo';

interface LoginPageProps {
  onLogin: (token: string, user: AppUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [loginMode, setLoginMode] = useState<'admin' | 'user'>('admin');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);

  // Standard sign-in fields
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-time Admin setup fields (when ADMIN_PASSCODE is unset and no admin hash exists yet)
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok && active) {
          const data = (await res.json()) as AuthStatusResponse;
          setAuthStatus(data);
        }
      } catch {
        // Keep safe fallback UI if network check fails momentarily
      } finally {
        if (active) setIsLoadingStatus(false);
      }
    };
    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSwitchMode = (mode: 'admin' | 'user') => {
    setLoginMode(mode);
    setErrorMessage(null);
    setPassword('');
    setSetupPassword('');
    setSetupConfirmPassword('');
    setUsername(mode === 'admin' ? 'admin' : '');
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanPassword = setupPassword.trim();
    const cleanConfirm = setupConfirmPassword.trim();

    if (cleanPassword.length < 3) {
      setErrorMessage('Administrator password must be at least 3 characters.');
      return;
    }
    if (cleanPassword !== cleanConfirm) {
      setErrorMessage('Passwords do not match. Please re-enter carefully.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: cleanPassword,
          name: 'Administrator',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Could not save administrator password.');
        return;
      }
      onLogin(data.token, data.user);
    } catch {
      setErrorMessage('Unable to reach authentication server. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanPassword) {
      setErrorMessage('Please enter both username and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portal: loginMode,
          username: cleanUsername,
          password: cleanPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Invalid credentials. Please try again.');
        return;
      }
      onLogin(data.token, data.user);
    } catch {
      setErrorMessage('Unable to reach authentication server. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showAdminFirstTimeSetup = loginMode === 'admin' && authStatus?.needsAdminSetup === true;

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 font-sans flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Left Brand & Methodology Panel */}
        <div className="lg:col-span-6 bg-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between">
          <div className="space-y-8">
            <div className="flex items-center space-x-3.5">
              <SystematicReviewLogo size={56} className="shrink-0" />
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  SysEvidence AI
                </h1>
                <p className="text-xs font-medium text-teal-300 tracking-wide uppercase mt-0.5">
                  Systematic Review &amp; Synthesis Studio
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-xl sm:text-2xl font-semibold text-white leading-snug">
                Structured evidence screening, full-text verification, and PRISMA reporting.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Sign in with an Administrator account to manage protocols and provision reviewer logins, or enter as a User to conduct assigned screening and data extraction.
              </p>
            </div>

            <div className="border-t border-slate-800 pt-6 space-y-4">
              <div className="flex items-start space-x-3">
                <span className="font-mono text-xs font-semibold text-teal-400 tabular-nums mt-0.5">
                  01
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Deduplication &amp; Boolean Screening
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    RIS, PubMed, Scopus, and Web of Science cohort ingestion with automated keyword matching.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <span className="font-mono text-xs font-semibold text-teal-400 tabular-nums mt-0.5">
                  02
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Full-Text PDF Retrieval &amp; Extraction
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    DOI-first PDF resolution, bulk ZIP export, and structured Cochrane/JBI extraction sheets.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <span className="font-mono text-xs font-semibold text-teal-400 tabular-nums mt-0.5">
                  03
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Live PRISMA Flow Synthesis
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Synchronized database counts, consolidated exclusion totals, and publication exports.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center space-x-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
              <span>Role-based session authentication</span>
            </span>
            <span className="font-mono text-slate-500">Admin &amp; Reviewer Access</span>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-white">
          <div className="w-full max-w-md mx-auto space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Sign in to your workspace
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Choose your portal below before entering the Home screen.
              </p>
            </div>

            {/* Two Login Portals: 1. Admin & 2. User */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => handleSwitchMode('admin')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center space-x-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  loginMode === 'admin'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>1. Admin</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchMode('user')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center space-x-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  loginMode === 'user'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>2. User</span>
              </button>
            </div>

            {/* Contextual Portal Notice */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              {showAdminFirstTimeSetup ? (
                <div className="flex items-start space-x-2.5">
                  <KeyRound className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">First-time Administrator setup:</strong>{' '}
                    Set your administrator password below to initialize your workspace and create user accounts.
                  </span>
                </div>
              ) : loginMode === 'admin' ? (
                <div className="flex items-start space-x-2.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">Administrator Portal:</strong>{' '}
                    Manage systematic review protocols, configure settings, and create new user logins with passwords.
                  </span>
                </div>
              ) : (
                <div className="flex items-start space-x-2.5">
                  <User className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">User / Reviewer Portal:</strong>{' '}
                    Sign in using the username and password created by your Administrator.
                  </span>
                </div>
              )}
            </div>

            {/* Inline Error Alert */}
            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Loading Auth Status Skeleton */}
            {isLoadingStatus ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Checking authentication status...
              </div>
            ) : showAdminFirstTimeSetup ? (
              /* One-Time Admin Setup Form */
              <form onSubmit={handleSetupAdmin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Administrator Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      type="text"
                      value="admin"
                      readOnly
                      className="w-full min-h-[44px] text-sm pl-10 pr-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="setup-admin-password" className="text-xs font-semibold text-slate-700 block">
                    Set Administrator Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      id="setup-admin-password"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Enter new admin password"
                      className="w-full min-h-[44px] text-sm pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword(!showSetupPassword)}
                      className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                    >
                      {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="setup-admin-confirm" className="text-xs font-semibold text-slate-700 block">
                    Confirm Administrator Password
                  </label>
                  <div className="relative">
                    <CheckCircle2 className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                    <input
                      id="setup-admin-confirm"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder="Re-enter admin password"
                      className="w-full min-h-[44px] text-sm pl-10 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center space-x-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <span>{isSubmitting ? 'Initializing Workspace...' : 'Save Password & Enter Home'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              /* Standard Login Form (Admin or User) */
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="login-username" className="text-xs font-semibold text-slate-700 block">
                    {loginMode === 'admin' ? 'Admin Username' : 'Username or Email'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={loginMode === 'admin' ? 'admin' : 'Enter username'}
                      className="w-full min-h-[44px] text-sm pl-10 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="text-xs font-semibold text-slate-700 block">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full min-h-[44px] text-sm pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full min-h-[44px] py-2.5 px-4 font-semibold text-sm rounded-xl shadow-xs transition-colors flex items-center justify-center space-x-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60 ${
                    loginMode === 'admin'
                      ? 'bg-teal-700 hover:bg-teal-800 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <span>
                    {isSubmitting
                      ? 'Signing in...'
                      : loginMode === 'admin'
                      ? 'Sign In as Administrator'
                      : 'Sign In as User'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
