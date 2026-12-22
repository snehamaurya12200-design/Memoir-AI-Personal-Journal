import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import {
  formatAuthError,
  isGoogleAuthConfigured,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signUpWithEmail,
} from '../lib/firebase.ts';

type AuthMode = 'signin' | 'signup' | 'forgot';

interface LandingViewProps {
  onSignIn: (rememberMe?: boolean) => Promise<void>;
  signingIn: boolean;
  error: string | null;
  unverifiedEmail?: string | null;
  onVerificationChecked?: () => Promise<boolean>;
  onSignOutUnverified?: () => Promise<void>;
}

const FLORAL_BG_SRC = '/assets/aistudio/download__4__6693b421.jpg';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function MemoirBotanicalMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="11" fill="#3D5552" />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="10.25"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      {/* Delicate open-page archive motif with soft blush bloom dot */}
      <path
        d="M10.5 13C10.5 11.62 11.62 10.5 13 10.5H17.25V25.5H13C11.62 25.5 10.5 24.38 10.5 23V13Z"
        stroke="#FAF6F1"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M25.5 13C25.5 11.62 24.38 10.5 23 10.5H18.75V25.5H23C24.38 25.5 25.5 24.38 25.5 23V13Z"
        stroke="#E9CFC9"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="14.5" r="2.1" fill="#EBC8C0" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

function getPasswordStrength(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: '' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[\d\W]/.test(password)) score += 1;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, label: labels[score] || 'Weak' };
}

export function LandingView({
  onSignIn,
  signingIn,
  error: externalError,
  unverifiedEmail,
  onVerificationChecked,
  onSignOutUnverified,
}: LandingViewProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);
  const displayError = localError || externalError;
  const busy = submitting || signingIn;

  function switchMode(next: AuthMode) {
    setMode(next);
    setLocalError(null);
    setFieldErrors({});
    setResetSentTo(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  function validateSignIn(): boolean {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email address is required.';
    else if (!EMAIL_RE.test(email.trim())) errs.email = 'Enter a valid email address.';
    if (!password) errs.password = 'Password is required.';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function validateSignUp(): boolean {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = 'Please enter your name.';
    if (!email.trim()) errs.email = 'Email address is required.';
    else if (!EMAIL_RE.test(email.trim())) errs.email = 'Enter a valid email address.';
    if (!password) errs.password = 'Create a password.';
    else if (password.length < 6) errs.password = 'Use at least 6 characters.';
    if (confirmPassword !== password) errs.confirmPassword = 'Passwords do not match.';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function validateForgot(): boolean {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email address is required.';
    else if (!EMAIL_RE.test(email.trim())) errs.email = 'Enter a valid email address.';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!validateSignIn()) return;
    setSubmitting(true);
    try {
      await signInWithEmail(email, password, rememberMe);
    } catch (err) {
      setLocalError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignUpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!validateSignUp()) return;
    setSubmitting(true);
    try {
      await signUpWithEmail(fullName, email, password);
    } catch (err) {
      setLocalError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!validateForgot()) return;
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setResetSentTo(email.trim());
    } catch (err) {
      setLocalError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleClick() {
    setLocalError(null);
    setFieldErrors({});
    await onSignIn(rememberMe);
  }

  async function handleCheckVerification() {
    if (!onVerificationChecked) return;
    setVerifyBusy(true);
    setVerifyMessage(null);
    setLocalError(null);
    try {
      const ok = await onVerificationChecked();
      if (!ok) {
        setVerifyMessage('Your email is not verified yet. Open the link we sent and try again.');
      }
    } catch (err) {
      setLocalError(formatAuthError(err));
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleResendVerification() {
    setVerifyBusy(true);
    setVerifyMessage(null);
    setLocalError(null);
    try {
      await resendVerificationEmail();
      setVerifyMessage('A fresh verification link has been sent to your inbox.');
    } catch (err) {
      setLocalError(formatAuthError(err));
    } finally {
      setVerifyBusy(false);
    }
  }

  const inputBase =
    'w-full h-11 pl-10 pr-4 text-sm bg-white/85 border border-[#DDD3C7] rounded-xl text-[#262421] placeholder:text-[#8E867B] transition-all focus:outline-none focus:bg-white focus:border-[#3D5552] focus:ring-4 focus:ring-[#3D5552]/12';
  const inputErr =
    'border-[#B44A4A] focus:border-[#B44A4A] focus:ring-[#B44A4A]/12';
  const primaryBtn =
    'w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-medium text-[#FCF9F6] rounded-xl bg-[#3D5552] hover:bg-[#2F4441] active:scale-[0.99] shadow-[0_8px_24px_-6px_rgba(47,68,65,0.42)] transition-all disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3D5552]/25';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-center items-center px-4 py-10 sm:px-6 sm:py-12">
      {/* Full-viewport dreamy botanical floral background */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden bg-gradient-to-br from-[#B6CDD8] via-[#E8D8D1] to-[#9AB4BE]"
      >
        {!bgFailed && (
          <img
            src={FLORAL_BG_SRC}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-center scale-[1.03]"
          />
        )}
        {/* Delicate ivory, blush & soft natural scrim to keep card effortlessly luminous and readable */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(250, 245, 240, 0.24) 0%, rgba(244, 232, 226, 0.14) 48%, rgba(212, 224, 229, 0.28) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(62% 56% at 50% 48%, rgba(255, 251, 247, 0.28) 0%, rgba(45, 58, 56, 0.12) 100%)',
          }}
        />
      </div>

      {/* Main Centered Translucent Glass Card */}
      <main className="relative z-10 w-full max-w-[448px]">
        <div className="rounded-[28px] bg-[#FFFCF8]/80 backdrop-blur-xl border border-white/75 shadow-[0_24px_70px_-18px_rgba(46,42,36,0.28),0_1px_0_rgba(255,255,255,0.85)_inset] px-7 py-8 sm:px-10 sm:py-10">
          {/* Shared Memoir AI Brand Header across Login, Sign Up, Forgot Password & Verification */}
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center gap-2.5 mb-3">
              <MemoirBotanicalMark className="w-9 h-9 shrink-0 shadow-[0_6px_16px_-6px_rgba(61,85,82,0.45)] rounded-[11px]" />
              <span className="font-display text-2xl font-medium tracking-tight text-[#262421]">
                Memoir AI
              </span>
            </div>
            <p className="text-[13px] text-[#5E5850] leading-relaxed">
              Your mind is for thinking. Let us remember.
            </p>
          </div>

          {/* Hairline botanical divider */}
          <div className="h-px w-full bg-gradient-to-r from-transparent via-[#DFD5C8] to-transparent mb-7" />

          {/* Email Verification Gate (preserves Firestore verified-user rule) */}
          {unverifiedEmail ? (
            <div key="verify" className="animate-memoir-auth-enter space-y-5">
              <div className="text-center">
                <div className="w-11 h-11 rounded-2xl bg-[#F5EAE6] border border-[#EAD4CC] text-[#8E5654] flex items-center justify-center mx-auto mb-4">
                  <Mail className="w-5 h-5" />
                </div>
                <h1 className="font-display text-[1.75rem] font-medium tracking-tight text-[#262421] mb-2">
                  Verify your email
                </h1>
                <p className="text-sm text-[#5E5850] leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-medium text-[#262421]">{unverifiedEmail}</span>. Confirm your address to open your memory archive.
                </p>
              </div>

              {(verifyMessage || localError) && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-3.5 rounded-xl text-xs leading-relaxed border ${
                    localError
                      ? 'bg-[#FDF3F2] border-[#EFCAC6] text-[#8A322F]'
                      : 'bg-[#EFF3F2] border-[#CEDAD7] text-[#2F4441]'
                  }`}
                >
                  {localError || verifyMessage}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleCheckVerification()}
                  className={primaryBtn}
                >
                  {verifyBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  I’ve verified — continue
                </button>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleResendVerification()}
                  className="w-full h-11 text-sm font-medium text-[#3A352F] bg-white/80 hover:bg-white border border-[#DDD3C7] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Resend verification email
                </button>
              </div>

              <p className="text-center text-xs text-[#5E5850] pt-1">
                <button
                  type="button"
                  onClick={() => void onSignOutUnverified?.()}
                  className="font-medium text-[#3D5552] hover:text-[#233230] underline underline-offset-4 decoration-[#3D5552]/35 transition-colors cursor-pointer"
                >
                  Sign out and use another account
                </button>
              </p>
            </div>
          ) : mode === 'signin' ? (
            /* --- SIGN IN VIEW --- */
            <div key="signin" className="animate-memoir-auth-enter">
              <div className="text-center mb-6">
                <h1 className="font-display text-[1.75rem] font-medium tracking-tight text-[#262421] mb-1.5">
                  Welcome back
                </h1>
                <p className="text-sm text-[#5E5850]">
                  Sign in to revisit your memories and documents.
                </p>
              </div>

              {isGoogleAuthConfigured && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogleClick()}
                    className="w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-medium text-[#262421] bg-white/88 hover:bg-white border border-[#DDD3C7] hover:border-[#C9BCAD] rounded-xl shadow-[0_1px_2px_rgba(38,36,33,0.05)] transition-all disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3D5552]/12"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#3D5552]" />
                    ) : (
                      <GoogleIcon />
                    )}
                    <span>{signingIn ? 'Connecting Google…' : 'Continue with Google'}</span>
                  </button>

                  <div className="my-5 flex items-center gap-3" role="separator">
                    <div className="h-px flex-1 bg-[#E4DACF]" />
                    <span className="text-xs text-[#7C756C] whitespace-nowrap">
                      or continue with email
                    </span>
                    <div className="h-px flex-1 bg-[#E4DACF]" />
                  </div>
                </>
              )}

              <form onSubmit={handleSignInSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="signin-email"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signin-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                      }}
                      placeholder="you@example.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'signin-email-error' : undefined}
                      className={`${inputBase} ${fieldErrors.email ? inputErr : ''}`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p id="signin-email-error" className="mt-1.5 text-xs text-[#9E3A37]">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signin-password"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signin-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                      }}
                      placeholder="Enter your password"
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? 'signin-password-error' : undefined}
                      className={`${inputBase} pr-11 ${fieldErrors.password ? inputErr : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="p-2 text-[#7C756C] hover:text-[#262421] absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="signin-password-error" className="mt-1.5 text-xs text-[#9E3A37]">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs text-[#57514A] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-[#CFC4B6] accent-[#3D5552] cursor-pointer"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#3D5552] hover:text-[#233230] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                {displayError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3.5 rounded-xl bg-[#FDF3F2] border border-[#EFCAC6] text-xs leading-relaxed text-[#8A322F]"
                  >
                    {displayError}
                  </div>
                )}

                <button type="submit" disabled={busy} className={primaryBtn}>
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-[#5E5850]">
                New to Memoir AI?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-medium text-[#3D5552] hover:text-[#233230] underline underline-offset-4 decoration-[#3D5552]/35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D5552]/25 rounded"
                >
                  Create account
                </button>
              </p>
            </div>
          ) : mode === 'signup' ? (
            /* --- SIGN UP VIEW --- */
            <div key="signup" className="animate-memoir-auth-enter">
              <div className="text-center mb-6">
                <h1 className="font-display text-[1.75rem] font-medium tracking-tight text-[#262421] mb-1.5">
                  Create your account
                </h1>
                <p className="text-sm text-[#5E5850]">
                  Begin a calm, private home for what matters.
                </p>
              </div>

              {isGoogleAuthConfigured && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogleClick()}
                    className="w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-medium text-[#262421] bg-white/88 hover:bg-white border border-[#DDD3C7] hover:border-[#C9BCAD] rounded-xl shadow-[0_1px_2px_rgba(38,36,33,0.05)] transition-all disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3D5552]/12"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#3D5552]" />
                    ) : (
                      <GoogleIcon />
                    )}
                    <span>{signingIn ? 'Connecting Google…' : 'Continue with Google'}</span>
                  </button>

                  <div className="my-5 flex items-center gap-3" role="separator">
                    <div className="h-px flex-1 bg-[#E4DACF]" />
                    <span className="text-xs text-[#7C756C] whitespace-nowrap">
                      or continue with email
                    </span>
                    <div className="h-px flex-1 bg-[#E4DACF]" />
                  </div>
                </>
              )}

              <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3.5">
                <div>
                  <label
                    htmlFor="signup-name"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
                      }}
                      placeholder="Your name"
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      className={`${inputBase} ${fieldErrors.fullName ? inputErr : ''}`}
                    />
                  </div>
                  {fieldErrors.fullName && (
                    <p className="mt-1 text-xs text-[#9E3A37]">{fieldErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                      }}
                      placeholder="you@example.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      className={`${inputBase} ${fieldErrors.email ? inputErr : ''}`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-[#9E3A37]">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                      }}
                      placeholder="At least 6 characters"
                      aria-invalid={Boolean(fieldErrors.password)}
                      className={`${inputBase} pr-11 ${fieldErrors.password ? inputErr : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="p-2 text-[#7C756C] hover:text-[#262421] absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {password && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1 flex gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              passwordStrength.score >= step
                                ? passwordStrength.score <= 1
                                  ? 'bg-[#B44A4A]'
                                  : passwordStrength.score === 2
                                    ? 'bg-[#C48B5B]'
                                    : 'bg-[#3D5552]'
                                : 'bg-[#E6DDD2]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] text-[#5E5850] whitespace-nowrap">
                        {passwordStrength.label}
                      </span>
                    </div>
                  )}
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-[#9E3A37]">{fieldErrors.password}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-confirm"
                    className="block text-xs font-medium text-[#47423C] mb-1.5"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword) {
                          setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                        }
                      }}
                      placeholder="Re-enter your password"
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      className={`${inputBase} pr-11 ${fieldErrors.confirmPassword ? inputErr : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showConfirmPassword}
                      className="p-2 text-[#7C756C] hover:text-[#262421] absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-[#9E3A37]">{fieldErrors.confirmPassword}</p>
                  )}
                </div>

                {displayError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3.5 rounded-xl bg-[#FDF3F2] border border-[#EFCAC6] text-xs leading-relaxed text-[#8A322F]"
                  >
                    {displayError}
                  </div>
                )}

                <div className="pt-1">
                  <button type="submit" disabled={busy} className={primaryBtn}>
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating account…</span>
                      </>
                    ) : (
                      <>
                        <span>Create account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              <p className="mt-6 text-center text-sm text-[#5E5850]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-medium text-[#3D5552] hover:text-[#233230] underline underline-offset-4 decoration-[#3D5552]/35 transition-colors cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </div>
          ) : (
            /* --- FORGOT PASSWORD VIEW --- */
            <div key="forgot" className="animate-memoir-auth-enter">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E5850] hover:text-[#262421] mb-5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to sign in
              </button>

              {resetSentTo ? (
                <div className="text-center space-y-5">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFF3F2] border border-[#CEDAD7] text-[#3D5552] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h1 className="font-display text-[1.75rem] font-medium tracking-tight text-[#262421] mb-2">
                      Check your inbox
                    </h1>
                    <p className="text-sm text-[#5E5850] leading-relaxed">
                      If an account exists for{' '}
                      <span className="font-medium text-[#262421]">{resetSentTo}</span>, we’ve sent a link to reset your password.
                    </p>
                  </div>
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className={primaryBtn}
                    >
                      Return to sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetSentTo(null)}
                      className="w-full h-11 text-sm font-medium text-[#3A352F] bg-white/80 hover:bg-white border border-[#DDD3C7] rounded-xl transition-colors cursor-pointer"
                    >
                      Try a different email
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-center mb-6">
                    <h1 className="font-display text-[1.75rem] font-medium tracking-tight text-[#262421] mb-1.5">
                      Reset your password
                    </h1>
                    <p className="text-sm text-[#5E5850] leading-relaxed">
                      Enter the email linked to your account and we’ll send a reset link.
                    </p>
                  </div>

                  <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="forgot-email"
                        className="block text-xs font-medium text-[#47423C] mb-1.5"
                      >
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#8E867B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                          }}
                          placeholder="you@example.com"
                          aria-invalid={Boolean(fieldErrors.email)}
                          className={`${inputBase} ${fieldErrors.email ? inputErr : ''}`}
                        />
                      </div>
                      {fieldErrors.email && (
                        <p className="mt-1.5 text-xs text-[#9E3A37]">{fieldErrors.email}</p>
                      )}
                    </div>

                    {displayError && (
                      <div
                        role="alert"
                        aria-live="polite"
                        className="p-3.5 rounded-xl bg-[#FDF3F2] border border-[#EFCAC6] text-xs leading-relaxed text-[#8A322F]"
                      >
                        {displayError}
                      </div>
                    )}

                    <button type="submit" disabled={busy} className={primaryBtn}>
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Sending link…</span>
                        </>
                      ) : (
                        <span>Send reset link</span>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-[11.5px] font-medium text-[#FFFFFF]/92 drop-shadow-[0_1px_3px_rgba(35,44,48,0.45)]">
          Private by default · Your memories stay strictly yours
        </p>
      </main>
    </div>
  );
}
