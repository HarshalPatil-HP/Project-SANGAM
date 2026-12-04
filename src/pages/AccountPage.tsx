import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';

type Action = 'login' | 'register' | 'verify' | 'password-reset' | 'password-reset/confirm';
type Profile = { name: string; college: string; introduction: string; skills: string[]; availability: string };
const labels: Record<Action, string> = {
  login: 'Sign in',
  register: 'Create account',
  verify: 'Verify email',
  'password-reset': 'Request password reset',
  'password-reset/confirm': 'Set new password',
};

async function accountRequest(path: string, method = 'GET', body?: object) {
  const response = await fetch('/api/v1/auth/' + path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message ?? 'The account service is unavailable.');
  return result.data;
}

export function AccountPage() {
  const [challenge] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    return { verify: fragment.get('verify'), reset: fragment.get('reset') };
  });
  const [action, setAction] = useState<Action>(challenge.verify ? 'verify' : challenge.reset ? 'password-reset/confirm' : 'login');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (challenge.verify || challenge.reset) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      return;
    }
    let active = true;
    accountRequest('profile').then((data) => { if (active) setProfile(data); }).catch(() => {});
    return () => { active = false; };
  }, [challenge]);

  async function perform(operation: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await operation();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    void perform(async () => {
      if (profile) {
        const skills = String(fields.skills).split(',').map((skill) => skill.trim()).filter(Boolean);
        setProfile(await accountRequest('profile', 'PATCH', { ...fields, skills }));
        setMessage('Profile saved.');
        return;
      }
      const token = action === 'verify' ? challenge.verify : challenge.reset;
      await accountRequest(action, 'POST', token ? { ...fields, token } : fields);
      if (action === 'login') {
        setProfile(await accountRequest('profile'));
      } else if (action === 'register' || action === 'password-reset') {
        setMessage('Check your email for the link.');
      } else {
        setAction('login');
        setMessage(action === 'verify' ? 'Email verified. You can sign in.' : 'Password updated. You can sign in.');
      }
    });
  }

  const input = 'w-full border border-light-outline-variant bg-light-surface px-3 py-2';
  const button = 'min-h-[44px] border px-4 py-2 disabled:opacity-50';
  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <Link className="mb-4 inline-block underline" to="/live-events">Browse live events and teams</Link>
      <h1 className="mb-5 text-2xl font-semibold">{profile ? 'Your account profile' : labels[action]}</h1>
      {!profile && (
        <nav className="mb-5 flex flex-wrap gap-2" aria-label="Account actions">
          {(['login', 'register', 'password-reset'] as const).map((choice) => (
            <button key={choice} className={button} disabled={busy} type="button"
              onClick={() => { setAction(choice); setMessage(''); }}>{labels[choice]}</button>
          ))}
        </nav>
      )}
      <form key={profile ? 'profile' : action} onSubmit={submit} className="grid gap-4">
        {profile ? (
          <>
            <label>Name<input className={input} name="name" defaultValue={profile.name} maxLength={80} required /></label>
            <label>College<input className={input} name="college" defaultValue={profile.college} maxLength={120} /></label>
            <label>Introduction<textarea className={input} name="introduction" defaultValue={profile.introduction} maxLength={1000} /></label>
            <label>Availability<input className={input} name="availability" defaultValue={profile.availability} maxLength={160} /></label>
            <label>Skills (comma separated)<input className={input} name="skills" defaultValue={profile.skills.join(', ')} /></label>
          </>
        ) : (
          <>
            {action === 'register' && <label>Name<input className={input} name="name" maxLength={80} required /></label>}
            {['login', 'register', 'password-reset'].includes(action) && (
              <label>Email<input className={input} name="email" type="email" autoComplete="email" maxLength={254} required /></label>
            )}
            {['login', 'register', 'password-reset/confirm'].includes(action) && (
              <label>Password<input className={input} name="password" type="password" required maxLength={256}
                minLength={action === 'login' ? undefined : 12}
                autoComplete={action === 'login' ? 'current-password' : 'new-password'} /></label>
            )}
          </>
        )}
        <button className={button + ' bg-light-primary text-light-on-primary'} disabled={busy}>
          {busy ? 'Working…' : profile ? 'Save profile' : labels[action]}
        </button>
      </form>
      {profile && <button className={button + ' mt-4'} disabled={busy} onClick={() => void perform(async () => {
        await accountRequest('logout', 'POST');
        setProfile(null);
        setAction('login');
      })}>Sign out</button>}
      {profile && <form className="mt-5 grid gap-2" onSubmit={(event) => {
        event.preventDefault();
        void perform(async () => {
          const response = await fetch('/api/v1/me/account', { method: 'DELETE',
            headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) });
          if (response.status === 409) throw new Error('Transfer or archive any teams you lead before deleting your account.');
          if (!response.ok) throw new Error('Could not request account deletion.');
          setProfile(null);
          setAction('login');
          setMessage('Account deletion requested. You are signed out.');
        });
      }}>
        <label><input type="checkbox" required /> Confirm account deletion and immediate sign-out</label>
        <button className={button} disabled={busy}>Request account deletion</button>
      </form>}
      <p role="status" className="mt-4">{message}</p>
    </main>
  );
}
