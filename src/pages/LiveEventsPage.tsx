import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';

type EventRecord = { id: string; title: string; organizer: string; description: string; minTeamSize: number; maxTeamSize: number;
  regCloseIso: string; sourceUrl: string; registrationUrl: string; registrationMode: string; status: string };
type Team = { _id: string; name: string; occupied: number; capacity: number; coordinationUrl?: string; leaderId?: string };
type Opening = { _id: string; title: string; skill: string; remaining: number };
type Request = { _id: string; introduction: string; status: string; teamId: string };

export async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    method, headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.status === 401) throw new Error('Sign in through the account portal to continue.');
  if (!response.ok || !data?.success) throw new Error(data?.message ?? 'The server is unavailable.');
  return data.data;
}

const input = 'border border-light-outline-variant px-3 py-2';
const button = 'border border-light-outline-variant px-3 py-2 disabled:opacity-50';
const section = 'grid gap-3 border border-light-outline-variant p-4';

export function LiveEventsPage() {
  const params = useParams();
  const location = useLocation();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [selected, setSelected] = useState<EventRecord>();
  const [teams, setTeams] = useState<Team[]>([]);
  const [ownTeams, setOwnTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState<(Team & { openings: Opening[] })>();
  const [requests, setRequests] = useState<Request[]>([]);
  const [review, setReview] = useState<Request[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [savedHistory, setSavedHistory] = useState<{ eventId: string; title: string; status: string }[]>([]);
  const [memberId, setMemberId] = useState('');
  const [roster, setRoster] = useState<{ teamId: string; members: { _id: string; name: string }[] }>();
  const [preferences, setPreferences] = useState({ reminders: false, recommendations: false });
  const [matches, setMatches] = useState<{ _id: string; teamId: string; matchedSkill: string; title: string }[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [hasNext, setHasNext] = useState(false);
  useEffect(() => {
    if (!params.id) return;
    let active = true;
    const task = location.pathname.startsWith('/events/')
      ? request<EventRecord>('/events/' + encodeURIComponent(params.id)).then(async (event) => {
        const rows = await request<Team[]>('/teams?eventId=' + encodeURIComponent(event.id));
        if (active) { setSelected(event); setTeams(rows); }
      })
      : request<Team & { openings: Opening[] }>('/teams/' + encodeURIComponent(params.id))
        .then((result) => { if (active) setTeam(result); });
    task.catch((error: Error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [params.id, location.pathname]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, page: String(page) });
    fetch('/api/v1/events?' + params, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('Could not load events.');
      const result = await response.json();
      setEvents(result.data.items);
      setHasNext(result.data.hasNext);
    }).catch((error: Error) => { if (error.name !== 'AbortError') setMessage(error.message); });
    return () => controller.abort();
  }, [query, page]);

  async function perform(work: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await work(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed.'); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>, work: (fields: FormData) => Promise<void>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void perform(() => work(fields));
  }

  async function selectEvent(event: EventRecord) {
    setSelected(event);
    setTeam(undefined);
    setReview([]);
    setTeams(await request<Team[]>('/teams?eventId=' + encodeURIComponent(event.id)));
  }
  async function loadDashboard() {
    setMemberId((await request<{ id: string }>('/auth/session')).id);
    setPreferences(await request<typeof preferences>('/me/preferences'));
    const [myTeams, myRequests, mySaves] = await Promise.all([
      request<Team[]>('/me/teams'), request<Request[]>('/me/join-requests'),
      request<typeof savedHistory>('/me/saved-events'),
    ]);
    setOwnTeams(myTeams);
    setRequests(myRequests);
    setSaved(mySaves.map((event) => event.eventId));
    setSavedHistory(mySaves);
  }
  async function selectTeam(id: string) {
    setReview([]);
    setTeam(await request<Team & { openings: Opening[] }>('/teams/' + id));
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-5 py-10">
      <h1 className="text-2xl font-semibold">Live hackathon directory</h1>
      <div className="flex flex-wrap gap-3">
        <Link className={button} to="/account">Account</Link>
        <Link className={button} to="/live-community">Community and hosting</Link>
        <button className={button} disabled={busy} onClick={() => void perform(loadDashboard)}>Load my activity</button>
      </div>
      <p role="status">{message}</p>
      {savedHistory.length > 0 && <section className={section}><h2>Saved events</h2>
        {savedHistory.map((item) => <button className={button} disabled={busy} key={item.eventId}
          onClick={() => void perform(async () => selectEvent(await request<EventRecord>('/events/' + item.eventId)))}>
          {item.title} · {item.status}</button>)}
      </section>}
      <section className={section}>
        <h2>Discovery preferences</h2>
        {(['reminders', 'recommendations'] as const).map((key) => <label key={key}>
          <input type="checkbox" checked={preferences[key]} disabled={busy} onChange={(event) => {
            const value = event.target.checked;
            void perform(async () => {
              await request('/me/preferences', 'PATCH', { [key]: value });
              setPreferences(await request<typeof preferences>('/me/preferences'));
              if (key === 'recommendations' && !value) setMatches([]);
            });
          }} /> {key === 'reminders' ? 'Remind me before saved events close' : 'Suggest openings matching my skills'}
        </label>)}
        {preferences.recommendations && <button className={button} disabled={busy} onClick={() => void perform(async () => {
          setMatches(await request<typeof matches>('/me/recommendations'));
        })}>Find matching openings</button>}
        {matches.map((match) => <button key={match._id} className={button} disabled={busy}
          onClick={() => void perform(() => selectTeam(match.teamId))}>{match.title} · {match.matchedSkill}</button>)}
      </section>
      <label>Search events <input className={input} value={query} maxLength={100}
        onChange={(event) => { setPage(1); setQuery(event.target.value); }} /></label>
      <div className="grid gap-2">
        {events.map((event) => <button key={event.id} className={button + ' text-left'} disabled={busy}
          onClick={() => void perform(() => selectEvent(event))}>{event.title} · {event.organizer}</button>)}
        {events.length === 0 && <p>No published events to display.</p>}
        <div className="flex gap-2">
          <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <button className={button} disabled={!hasNext} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
      {selected && <section className={section}>
        <h2 className="font-semibold">{selected.title}</h2>
        <p>{selected.description}</p>
        <p>Registration closes {new Date(selected.regCloseIso).toLocaleString()}</p>
        <a className="underline" href={selected.sourceUrl}>Official source</a>
        {selected.status === 'published' && selected.registrationMode !== 'native' && Date.parse(selected.regCloseIso) > Date.now() &&
          <a className="underline" href={selected.registrationUrl}>Organizer registration</a>}
        {selected.status === 'published' && selected.registrationMode === 'native' && <button className={button}
          disabled={busy} onClick={() => void perform(async () => {
            await request('/events/' + selected.id + '/registrations', 'POST', { confirm: true });
            setMessage('Registration confirmed.');
          })}>Register as an individual</button>}
        <div className="flex gap-2">
          <button className={button} disabled={busy} onClick={() => void perform(async () => {
            const exists = saved.includes(selected.id);
            await request('/me/saved-events/' + selected.id, exists ? 'DELETE' : 'PUT');
            setSaved(exists ? saved.filter((id) => id !== selected.id) : [...saved, selected.id]);
            setSavedHistory(await request<typeof savedHistory>('/me/saved-events'));
          })}>{saved.includes(selected.id) ? 'Remove saved event' : 'Save event'}</button>
        </div>
        <form className="grid gap-2" onSubmit={(event) => submit(event, async (fields) => {
          await request('/events/' + selected.id + '/reports', 'POST', { reason: fields.get('reason') });
          setMessage('Report submitted.');
        })}>
          <label>Report reason <input className={input} name="reason" required maxLength={500} /></label>
          <button className={button} disabled={busy}>Report event</button>
        </form>
        <form className="grid gap-2" onSubmit={(event) => submit(event, async (fields) => {
          await request('/teams', 'POST', { eventId: selected.id, name: fields.get('name'),
            description: fields.get('description'), capacity: Number(fields.get('capacity')) });
          await selectEvent(selected);
          setMessage('Team created.');
        })}>
          <label>Team name <input className={input} name="name" required maxLength={80} /></label>
          <label>Description <input className={input} name="description" required maxLength={1000} /></label>
          <label>Capacity <input className={input} name="capacity" type="number" required
            min={selected.minTeamSize} max={selected.maxTeamSize} /></label>
          <button className={button} disabled={busy}>Create team</button>
        </form>
        {teams.map((item) => <button key={item._id} className={button} disabled={busy}
          onClick={() => void perform(() => selectTeam(item._id))}>{item.name} ({item.occupied}/{item.capacity})</button>)}
      </section>}
      {team && <section className={section}>
        <h2>{team.name}</h2>
        {team.openings.map((opening) => <form className="grid gap-2" key={opening._id}
          onSubmit={(event) => submit(event, async (fields) => {
            await request('/teams/' + team._id + '/openings/' + opening._id + '/requests', 'POST',
              { introduction: fields.get('introduction') });
            setMessage('Request submitted.');
          })}>
          <label>{opening.title} · {opening.skill} · {opening.remaining} available
            <textarea className={input + ' block w-full'} name="introduction" placeholder="Introduce yourself" required maxLength={1000} />
          </label>
          <button className={button} disabled={busy}>Apply</button>
        </form>)}
        <button className={button} disabled={busy} onClick={() => void perform(async () => {
          setReview(await request<Request[]>('/teams/' + team._id + '/join-requests'));
        })}>Load applications as leader</button>
        {review.map((item) => <div className="grid gap-2" key={item._id}>
          <p>{item.introduction} ({item.status})</p>
          {item.status === 'pending' && <div className="flex gap-2">
            {(['accepted', 'declined'] as const).map((decision) => <button key={decision} className={button} disabled={busy}
              onClick={() => void perform(async () => {
                await request('/teams/' + team._id + '/join-requests/' + item._id + '/decision', 'POST', { decision });
                setReview(await request<Request[]>('/teams/' + team._id + '/join-requests'));
              })}>{decision === 'accepted' ? 'Accept' : 'Decline'}</button>)}
          </div>}
        </div>)}
        {ownTeams.some((item) => item._id === team._id) && <form className="grid gap-2"
          onSubmit={(event) => submit(event, async (fields) => {
            await request('/teams/' + team._id + '/openings', 'POST', { title: fields.get('title'),
              skill: fields.get('skill'), seats: Number(fields.get('seats')),
              closesAt: new Date(String(fields.get('closesAt'))).toISOString() });
            await selectTeam(team._id);
          })}>
          <label>Opening title <input className={input} name="title" required maxLength={80} /></label>
          <label>Skill <input className={input} name="skill" required maxLength={80} /></label>
          <label>Seats <input className={input} name="seats" type="number" min={1} max={100} required /></label>
          <label>Deadline (your local time) <input className={input} name="closesAt" type="datetime-local" required /></label>
          <button className={button} disabled={busy}>Publish opening as leader</button>
        </form>}
      </section>}
      {ownTeams.map((item) => <section className={section} key={item._id}>
        <button className={button} disabled={busy} onClick={() => void perform(() => selectTeam(item._id))}>{item.name}</button>
        {item.coordinationUrl && <a className="underline" href={item.coordinationUrl}>Team coordination</a>}
        <button className={button} disabled={busy} onClick={() => void perform(async () => {
          setRoster({ teamId: item._id, members: await request('/teams/' + item._id + '/roster') });
        })}>View roster</button>
        {roster?.teamId === item._id && roster.members.map((member) => <div key={member._id}>{member.name}
          {memberId === item.leaderId && member._id !== memberId && <button className={button} disabled={busy}
            onClick={() => void perform(async () => {
              if (!window.confirm('Transfer leadership to ' + member.name + '?')) return;
              await request('/teams/' + item._id + '/transfer', 'POST', { accountId: member._id });
              await loadDashboard();
            })}>Transfer leadership</button>}
          {memberId === item.leaderId && member._id !== memberId && <button className={button} disabled={busy}
            onClick={() => void perform(async () => {
              const reason = window.prompt('Reason for removing ' + member.name);
              if (!reason?.trim()) return;
              await request('/teams/' + item._id + '/members/' + member._id, 'DELETE', { reason });
              setRoster({ teamId: item._id, members: await request('/teams/' + item._id + '/roster') });
              await loadDashboard();
            })}>Remove member</button>}
        </div>)}
        {memberId === item.leaderId && <form className="grid gap-2" onSubmit={(event) => submit(event, async (fields) => {
          await request('/teams/' + item._id + '/coordination', 'PATCH', { url: fields.get('url') });
          await loadDashboard();
        })}><label>Private coordination URL<input className={input} name="url" type="url" required /></label>
          <button className={button} disabled={busy}>Save coordination link</button></form>}
        <button className={button} disabled={busy} onClick={() => void perform(async () => {
          const action = memberId === item.leaderId ? 'archive' : 'leave';
          if (!window.confirm('Confirm ' + action + ' for ' + item.name + '?')) return;
          await request('/teams/' + item._id + '/' + action, 'POST');
          setTeam(undefined);
          await loadDashboard();
        })}>{memberId === item.leaderId ? 'Archive team' : 'Leave team'}</button>
        <button className={button} disabled={busy} onClick={() => void perform(async () => {
          await request('/teams/' + item._id + '/registration-consent', 'PUT', { confirm: true });
          setMessage('Consent saved for the current roster.');
        })}>Consent to team registration</button>
        <button className={button} disabled={busy} onClick={() => void perform(async () => {
          await request('/teams/' + item._id + '/registration', 'POST');
          setMessage('Team registration confirmed.');
        })}>Register team as leader</button>
      </section>)}
      {requests.map((item) => <section className={section} key={item._id}>
        <p>{item.introduction} · {item.status}</p>
        {item.status === 'pending' && <button disabled={busy} className={button} onClick={() => void perform(async () => {
          await request('/join-requests/' + item._id + '/withdraw', 'POST');
          await loadDashboard();
        })}>Withdraw request</button>}
      </section>)}
    </div>
  );
}
