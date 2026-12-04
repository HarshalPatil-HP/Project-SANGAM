import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  confirmPasswordReset,
  completePendingVerification,
  createAccount,
  openVerificationLink,
  requestPasswordReset,
  resendVerificationLink,
  signInMember,
} from '../store/hackaddaStore';

type AuthView = 'signin' | 'signup' | 'verify' | 'reset';

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnTo = searchParams.get('returnTo') || '/dashboard';

  const [incomingLink] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [view, setView] = useState<AuthView>(incomingLink.has('verify') ? 'verify' : incomingLink.has('reset') ? 'reset' : 'signin');
  const [authNotice, setAuthNotice] = useState('');
  useEffect(() => {
    if (incomingLink.has('verify') || incomingLink.has('reset')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [incomingLink]);

  // Sign In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Create Account state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Verify Inbox state
  const [pendingEmail, setPendingEmail] = useState('');
  const [verifyToken, setVerifyToken] = useState<string | null>(incomingLink.get('verify'));
  const [verifyFeedback, setVerifyFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Reset Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(incomingLink.get('reset'));
  const [newPass, setNewPass] = useState('');
  const [resetConfirmMsg, setResetConfirmMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [busy, setBusy] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLoginError(null);
    const res = await signInMember(loginEmail, loginPass);
    setBusy(false);
    if (!res.ok) {
      setLoginError(res.error || 'Could not sign in.');
      if (res.needsVerification) {
        setPendingEmail(loginEmail);
      }
      return;
    }
    navigate(returnTo);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setRegError(null);
    const res = await createAccount({ name: regName, email: regEmail, password: regPass });
    setBusy(false);
    if (!res.ok) {
      setRegError(res.error || 'Could not create account.');
      return;
    }
    setPendingEmail(res.email ?? regEmail);
    setVerifyToken(res.token ?? null);
    setVerifyFeedback(null);
    setView('verify');
  };

  const handleOpenVerificationLink = async () => {
    if (!verifyToken) return;
    setBusy(true);
    const res = await openVerificationLink(verifyToken);
    setBusy(false);
    if (!res.ok) {
      setVerifyFeedback({ kind: 'err', text: res.error || 'Verification failed.' });
      return;
    }
    if (!res.member) {
      setAuthNotice('Email verified. Sign in on this device, or return to your other device and sign in there.');
      setView('signin');
      return;
    }
    setVerifyFeedback({
      kind: 'ok',
      text: 'Email verified and account activated! Redirecting...',
    });
    setTimeout(() => navigate(returnTo), 700);
  };

  const handleContinueAfterVerification = async () => {
    setBusy(true);
    const res = await completePendingVerification();
    setBusy(false);
    if (res.ok) {
      navigate(returnTo);
      return;
    }
    if ('needsSignIn' in res && res.needsSignIn) {
      setLoginEmail(pendingEmail);
      setAuthNotice('Sign in with your email and password to continue after verification.');
      setView('signin');
      return;
    }
    setVerifyFeedback({ kind: 'err', text: 'Could not sign in yet. Finish email verification first, then try again. You can also use the Sign in tab.' });
  };

  const handleResendVerification = async () => {
    setBusy(true);
    const res = await resendVerificationLink(pendingEmail);
    setBusy(false);
    if (!res.ok) {
      setVerifyFeedback({ kind: 'err', text: res.error || 'Could not resend verification.' });
      return;
    }
    if (res.token) setVerifyToken(res.token);
    setVerifyFeedback({
      kind: 'ok',
      text: 'If this address is pending verification, a fresh single-use link was sent.',
    });
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResetConfirmMsg(null);
    const res = await requestPasswordReset(resetEmail);
    setBusy(false);
    setResetNotice(res.message);
    setResetToken(res.simulatedToken ?? null);
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) return;
    setBusy(true);
    const res = await confirmPasswordReset(resetToken, newPass);
    setBusy(false);
    if (!res.ok) {
      setResetConfirmMsg({ kind: 'err', text: res.error || 'Reset failed.' });
      return;
    }
    setResetConfirmMsg({
      kind: 'ok',
      text: 'Password updated and existing sessions signed out. You can sign in now.',
    });
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center px-5 sm:px-8 py-10 lg:py-16">
      <div className="w-full max-w-lg bg-light-surface-container-lowest border border-light-on-surface p-6 sm:p-8 flex flex-col gap-6">
        {authNotice && <p role="status" className="font-body text-body-sm text-light-primary">{authNotice}</p>}
        <Link to="/account" className="underline">Open the server-backed account portal</Link>
        {/* View Switcher Tabs */}
        <div className="grid grid-cols-4 border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm">
          {(
            [
              ['signin', 'Sign in'],
              ['signup', 'Sign up'],
              ['verify', 'Inbox'],
              ['reset', 'Reset'],
            ] as [AuthView, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setView(k)}
              className={`min-h-[44px] px-2 ${
                view === k
                  ? 'bg-light-on-surface text-light-inverse-on-surface font-semibold'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* SIGN IN VIEW */}
        {view === 'signin' && (
          <>
            <div className="flex flex-col gap-1.5">
              <p className="font-mono text-mono-sm text-light-primary uppercase">ACCOUNT ACCESS</p>
              <h1 className="font-headline text-headline-lg">Sign in to HackAdda</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                Sign in with your email and password to apply to teams or manage your roster.
              </p>
              {returnTo !== '/dashboard' && (
                <p className="font-mono text-mono-sm text-light-primary mt-1">
                  Will return to: {returnTo}
                </p>
              )}
            </div>

            <form onSubmit={handleSignIn} className="flex flex-col gap-5">
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">Email address</span>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="asha@cauvery.edu.in"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">Password</span>
                <input
                  type="password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>

              {loginError && (
                <div role="alert" className="p-4 bg-light-error-container border border-light-error font-body text-body-sm text-light-on-error-container">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="pt-4 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setView('reset')}
                className="font-label text-label-md text-light-primary hover:underline min-h-[44px] inline-flex items-center"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => setView('signup')}
                className="font-label text-label-md text-light-on-surface hover:underline min-h-[44px] inline-flex items-center"
              >
                Create account →
              </button>
            </div>
          </>
        )}

        {/* CREATE ACCOUNT VIEW */}
        {view === 'signup' && (
          <>
            <div>
              <p className="font-mono text-mono-sm text-light-primary uppercase">
                NEW STUDENT ACCOUNT
              </p>
              <h1 className="font-headline text-headline-lg mt-1">Create account</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                Verify your email once before applying to teams or opening seats for your own.
              </p>
            </div>

            <form onSubmit={handleCreateAccount} className="flex flex-col gap-5">
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">Full name</span>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Asha Nair"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">College or personal email</span>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@college.edu.in"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">
                  Password (minimum 12 characters)
                </span>
                <input
                  type="password"
                  value={regPass}
                  onChange={(e) => setRegPass(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>

              {regError && (
                <div role="alert" className="p-4 bg-light-error-container border border-light-error font-body text-body-sm text-light-on-error-container">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                {busy ? 'Creating...' : 'Create account & send link'}
              </button>
            </form>

            <div className="pt-4 border-t border-light-outline-variant flex items-center justify-between">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Already have an account?
              </span>
              <button
                type="button"
                onClick={() => setView('signin')}
                className="font-label text-label-md text-light-primary hover:underline min-h-[44px] inline-flex items-center"
              >
                Sign in →
              </button>
            </div>
          </>
        )}

        {/* CHECK INBOX / EMAIL VERIFICATION VIEW */}
        {view === 'verify' && (
          <>
            <div className="flex flex-col gap-1.5">
              <p className="font-mono text-mono-sm text-light-primary uppercase">
                ACCOUNT VERIFICATION
              </p>
              <h1 className="font-headline text-headline-lg">Check your inbox</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                {pendingEmail
                  ? `Verification ready for ${pendingEmail}.`
                  : verifyToken ? 'Confirm your email using the button below.' : 'Create an account first to receive a single-use verification link.'}
              </p>
            </div>

            {verifyToken ? (
              <div className="border border-light-on-surface bg-light-surface-container-low p-5 flex flex-col gap-4">
                <p className="font-mono text-mono-sm text-light-on-surface-variant break-all">
                  TOKEN: {verifyToken} (single-use)
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOpenVerificationLink}
                  className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Open verification link
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerification}
                  className="w-full min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
                >
                  Resend verification email
                </button>
              </div>
            ) : pendingEmail ? (
              <div className="border border-light-outline-variant p-5 flex flex-col gap-4">
                <p className="font-body text-body-sm">Open the verification email sent to {pendingEmail}. Check your spam folder too.</p>
                <button type="button" disabled={busy} onClick={handleResendVerification}
                  className="w-full min-h-[44px] border border-light-on-surface font-label text-label-md">Resend verification email</button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setView('signup')}
                className="w-full min-h-[44px] border border-light-on-surface font-label text-label-md"
              >
                Go to Create account
              </button>
            )}

            {pendingEmail && (
              <div className="flex flex-col gap-3">
                <p className="font-body text-body-sm text-light-on-surface-variant">Verified on your phone or another browser? Continue here to sign in on this device.</p>
                <button type="button" disabled={busy} onClick={handleContinueAfterVerification}
                  className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md">
                  {busy ? 'Checking...' : "I've verified my email"}
                </button>
              </div>
            )}

            {verifyFeedback && (
              <div
                role="status"
                className={`p-4 border font-body text-body-sm ${
                  verifyFeedback.kind === 'err'
                    ? 'bg-light-error-container border-light-error text-light-on-error-container'
                    : 'bg-success-container border-success text-on-success-container'
                }`}
              >
                {verifyFeedback.text}
              </div>
            )}
          </>
        )}

        {/* RESET PASSWORD VIEW */}
        {view === 'reset' && (
          <>
            <div className="flex flex-col gap-1.5">
              <p className="font-mono text-mono-sm text-light-primary uppercase">
                ACCOUNT RECOVERY
              </p>
              <h1 className="font-headline text-headline-lg">Reset password</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                Enter your email address. Responses never reveal whether an account exists.
              </p>
            </div>

            <form onSubmit={handleResetRequest} className="flex flex-col gap-5">
              <label className="flex flex-col gap-2">
                <span className="font-label text-label-md">Email address</span>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@college.edu.in"
                  className="w-full px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Send reset link
              </button>
            </form>

            {resetNotice && (
              <div role="status" className="p-4 bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm leading-relaxed">
                {resetNotice}
              </div>
            )}

            {resetToken && (
              <form
                onSubmit={handleConfirmReset}
                className="border border-light-on-surface bg-light-surface-container-low p-5 flex flex-col gap-4"
              >
                <p className="font-mono text-mono-sm text-light-primary uppercase break-all">
                  SIMULATED RESET LINK ({resetToken})
                </p>
                <label className="flex flex-col gap-2">
                  <span className="font-label text-label-md">New password (12+ chars)</span>
                  <input
                    type="password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="w-full px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] bg-light-on-surface text-light-inverse-on-surface font-label text-label-md"
                >
                  Open reset link &amp; update password
                </button>
              </form>
            )}

            {resetConfirmMsg && (
              <div
                role="status"
                className={`p-4 border font-body text-body-sm ${
                  resetConfirmMsg.kind === 'err'
                    ? 'bg-light-error-container border-light-error text-light-on-error-container'
                    : 'bg-success-container border-success text-on-success-container'
                }`}
              >
                {resetConfirmMsg.text}
              </div>
            )}
          </>
        )}

        <div className="text-center pt-gutter-xs">
          <Link to="/explore" className="font-mono text-mono-sm text-light-on-surface-variant hover:underline">
            Back to Explore
          </Link>
        </div>
      </div>
    </div>
  );
};
