import { useEffect, useRef, useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpenCheck,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AuthUser, UserRole } from '../types';
import { generateNumericPin } from '../utils/memberId';
import {
  getRoleSelectionOption,
  ROLE_SELECTION_OPTIONS,
} from '../utils/roleSelection';

interface LoginViewProps {
  needsAdminSetup: boolean;
  envAdminConfigured?: boolean;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function LoginView({
  needsAdminSetup,
  envAdminConfigured = false,
  onAuthenticated,
}: LoginViewProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [memberId, setMemberId] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [seedSampleCohort, setSeedSampleCohort] = useState(true);
  const [cohortPin, setCohortPin] = useState('');
  const [showCohortPin, setShowCohortPin] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const memberIdRef = useRef<HTMLInputElement | null>(null);
  const pinRef = useRef<HTMLInputElement | null>(null);

  const isAdminBootstrap = selectedRole === 'admin' && needsAdminSetup;
  const activeRoleOption = selectedRole
    ? getRoleSelectionOption(selectedRole)
    : null;

  useEffect(() => {
    setErrorMessage(null);
    setPin('');
    if (selectedRole === 'admin' && needsAdminSetup) {
      setMemberId('ADM-001');
    } else if (selectedRole) {
      setMemberId('');
      requestAnimationFrame(() => memberIdRef.current?.focus());
    }
  }, [selectedRole, needsAdminSetup]);

  const handleSelectRole = (role: UserRole) => {
    setErrorMessage(null);
    setSelectedRole(role);
  };

  const handleBackToRolePicker = () => {
    setErrorMessage(null);
    setPin('');
    setMemberId('');
    setSelectedRole(null);
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const normalizedId = memberId.trim().toUpperCase();
    const trimmedPin = pin
      .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
      .replace(/\u00A0/g, ' ')
      .trim();

    if (!normalizedId || !trimmedPin) {
      setErrorMessage('Enter both your Member ID and PIN.');
      if (!normalizedId) {
        memberIdRef.current?.focus();
      } else {
        pinRef.current?.focus();
      }
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: {
            memberId: normalizedId,
            pin: trimmedPin,
            expectedRole: selectedRole ?? undefined,
          },
        }
      );
      onAuthenticated(result.token, result.user);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to sign in. Check your Member ID and PIN.'
      );
      setPin('');
      pinRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (memberId.trim().length < 3) {
      setErrorMessage('Admin Member ID must be at least 3 characters.');
      return;
    }
    if (name.trim().length < 2) {
      setErrorMessage('Enter your full name.');
      return;
    }
    if (pin.trim().length < 4) {
      setErrorMessage('PIN must be at least 4 characters.');
      return;
    }
    if (seedSampleCohort && cohortPin.trim().length < 4) {
      setErrorMessage(
        'Cohort PIN must be at least 4 characters when seeding sample members.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/auth/bootstrap-admin',
        {
          method: 'POST',
          body: {
            memberId: memberId.trim().toUpperCase(),
            name: name.trim(),
            pin: pin.trim(),
            seedSampleCohort,
            cohortPin: seedSampleCohort ? cohortPin.trim() : undefined,
          },
        }
      );
      onAuthenticated(result.token, result.user);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Failed to initialize administrator account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await credential.user.getIdToken();
      const result = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/auth/firebase',
        {
          method: 'POST',
          body: { idToken },
        }
      );
      onAuthenticated(result.token, result.user);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Google Sign-In could not match an invited Member ID.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderRoleIcon = (role: UserRole) => {
    if (role === 'student') {
      return <GraduationCap className="h-5 w-5 text-sky-300" aria-hidden="true" />;
    }
    if (role === 'teacher') {
      return (
        <BookOpenCheck className="h-5 w-5 text-indigo-300" aria-hidden="true" />
      );
    }
    return <ShieldCheck className="h-5 w-5 text-amber-300" aria-hidden="true" />;
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-screen max-w-[1280px] items-center px-6 py-10">
      <div className="cosmic-panel grid w-full grid-cols-1 overflow-hidden rounded-2xl lg:grid-cols-12 items-stretch">
        {/* Left Visual & Platform Context */}
        <div className="relative flex flex-col justify-between overflow-hidden border-b border-slate-800/80 bg-[#070913] p-8 lg:col-span-6 lg:border-b-0 lg:border-r lg:p-10">
          {!imageFailed ? (
            <img
              src="/src/assets/images/login_galaxy_nebula_1796815834278.jpg"
              alt="Spiral galaxy observatory backdrop"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-indigo-950/70 via-[#070913] to-sky-950/50"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#070913] via-[#070913]/65 to-[#070913]/30"
          />

          <div className="relative z-10 flex items-center justify-between">
            <span className="font-display text-xl font-semibold tracking-tight text-slate-50">
              Exceed
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Invite-Only Cohort</span>
            </span>
          </div>

          <div className="relative z-10 mt-14 space-y-5 lg:mt-24">
            <h1 className="font-display text-3xl font-semibold leading-tight text-slate-50 sm:text-4xl">
              Focused Java mastery in a private coding observatory.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Select whether you are a Student, Teacher, or Admin first. Admins issue
              private Student and Teacher IDs before members sign in with their ID
              and PIN.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-slate-400">
              <span>Java OpenJDK</span>
              <span aria-hidden="true">·</span>
              <span>Hidden Test Suites</span>
              <span aria-hidden="true">·</span>
              <span>Daily Streak Leaderboard</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-8 lg:col-span-6 lg:p-12">
          {!selectedRole ? (
            <div className="space-y-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-sky-300">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Step 1 · Select Role</span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-semibold text-slate-50">
                  Who is accessing Exceed?
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Choose your role first. Administrators generate Student and
                  Teacher Member IDs from the Admin portal.
                </p>
              </div>

              <div className="space-y-3" role="group" aria-label="Choose portal role">
                {ROLE_SELECTION_OPTIONS.map((option) => (
                  <button
                    key={option.role}
                    type="button"
                    onClick={() => handleSelectRole(option.role)}
                    className="group flex w-full items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-left transition-all hover:border-indigo-400/60 hover:bg-slate-900/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="mt-0.5 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 shrink-0">
                        {renderRoleIcon(option.role)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-display text-base font-semibold text-slate-100">
                            {option.title}
                          </span>
                          {option.role === 'admin' && needsAdminSetup && (
                            <span className="text-xs font-medium text-amber-300">
                              · First-time setup available
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {option.subtitle}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-200"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : isAdminBootstrap ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-5">
              <div>
                <button
                  type="button"
                  onClick={handleBackToRolePicker}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Change role</span>
                </button>
                <div className="mt-3 flex items-center gap-2 text-xs font-medium text-sky-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Step 2 · Initialize Admin</span>
                </div>
                <h2 className="mt-1.5 font-display text-2xl font-semibold text-slate-50">
                  Claim Administrator Account
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Create your primary Admin ID to open the Admin generator and issue
                  Student &amp; Teacher IDs.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="setup-member-id"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Admin Member ID
                  </label>
                  <input
                    id="setup-member-id"
                    type="text"
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value.toUpperCase())}
                    placeholder="ADM-001"
                    className="cosmic-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm uppercase"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-name"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Administrator Name
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dr. Ada Lovelace"
                    className="cosmic-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-pin"
                  className="block text-xs font-medium text-slate-300"
                >
                  Admin PIN
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="setup-pin"
                    type={showPin ? 'text' : 'password'}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Minimum 4 characters"
                    className="cosmic-input w-full rounded-lg py-2.5 pl-3.5 pr-10 font-mono text-sm"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPin ? 'Hide admin PIN' : 'Show admin PIN'}
                    onClick={() => setShowPin((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-slate-950/50 p-4 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedSampleCohort}
                    onChange={(e) => setSeedSampleCohort(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                  />
                  <span className="text-xs leading-relaxed text-slate-300">
                    Include sample roster (Teacher{' '}
                    <span className="font-mono text-slate-100">TCH-101</span> and
                    Students{' '}
                    <span className="font-mono text-slate-100">
                      STU-101, STU-102, STU-103
                    </span>
                    ) with active streak history
                  </span>
                </label>

                {seedSampleCohort && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="setup-cohort-pin"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Initial PIN for Sample Teacher &amp; Students
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setCohortPin(generateNumericPin(4));
                          setShowCohortPin(true);
                        }}
                        className="text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
                      >
                        Generate PIN
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="setup-cohort-pin"
                        type={showCohortPin ? 'text' : 'password'}
                        value={cohortPin}
                        onChange={(e) => setCohortPin(e.target.value)}
                        placeholder="Set shared PIN (min 4 chars)"
                        className="cosmic-input w-full rounded-lg py-2 pl-3.5 pr-10 font-mono text-sm"
                        required={seedSampleCohort}
                      />
                      <button
                        type="button"
                        aria-label={
                          showCohortPin ? 'Hide cohort PIN' : 'Show cohort PIN'
                        }
                        onClick={() => setShowCohortPin((prev) => !prev)}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
                      >
                        {showCohortPin ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
              >
                {submitting
                  ? 'Initializing Academy...'
                  : 'Create Admin & Generate Member IDs'}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div>
                <button
                  type="button"
                  onClick={handleBackToRolePicker}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Change role</span>
                </button>
                <div className="mt-3 flex items-center gap-2 text-xs font-medium text-indigo-300">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Step 2 · {activeRoleOption?.title} Access</span>
                </div>
                <h2 className="mt-1.5 font-display text-2xl font-semibold text-slate-50">
                  Sign in as {activeRoleOption?.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {selectedRole === 'admin'
                    ? 'Enter your Administrator ID and PIN to generate Student and Teacher IDs.'
                    : 'Enter the Member ID and PIN issued by your administrator.'}
                </p>
              </div>

              {needsAdminSetup && selectedRole !== 'admin' && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3 text-xs leading-relaxed text-amber-200">
                  No Student or Teacher IDs have been issued yet. Go back and select{' '}
                  <button
                    type="button"
                    onClick={() => handleSelectRole('admin')}
                    className="font-semibold underline hover:text-amber-100"
                  >
                    Admin
                  </button>{' '}
                  first to initialize the portal and generate Member IDs.
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-member-id"
                    className="block text-xs font-medium text-slate-300"
                  >
                    {activeRoleOption?.idLabel || 'Member ID'}
                  </label>
                  <input
                    ref={memberIdRef}
                    id="login-member-id"
                    type="text"
                    value={memberId}
                    onChange={(e) => {
                      setMemberId(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={activeRoleOption?.idPlaceholder || 'STU-101'}
                    autoComplete="username"
                    autoCapitalize="characters"
                    spellCheck={false}
                    autoFocus
                    className="cosmic-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm uppercase"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-pin"
                    className="block text-xs font-medium text-slate-300"
                  >
                    PIN
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      ref={pinRef}
                      id="login-pin"
                      type={showPin ? 'text' : 'password'}
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Enter your PIN"
                      autoComplete="current-password"
                      className="cosmic-input w-full rounded-lg py-2.5 pl-3.5 pr-10 font-mono text-sm"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                      onClick={() => setShowPin((prev) => !prev)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
                    >
                      {showPin ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                >
                  {submitting
                    ? 'Verifying Credentials...'
                    : `Sign In as ${activeRoleOption?.title}`}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-800" />
                <span className="mx-3 text-xs text-slate-500">or linked account</span>
                <div className="flex-grow border-t border-slate-800" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting}
                className="w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-400/50 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                Sign in with Invited Google Account
              </button>

              {selectedRole === 'admin' && envAdminConfigured && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs leading-relaxed text-slate-400">
                  Need to reset your Admin Member ID or PIN? Update{' '}
                  <span className="font-mono text-slate-200">ADMIN_MEMBER_ID</span>{' '}
                  and <span className="font-mono text-slate-200">ADMIN_PIN</span> in
                  your project Secrets, or clear both Secrets to unlock first-time
                  Admin setup here.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
