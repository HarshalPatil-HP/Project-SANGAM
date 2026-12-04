import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { request } from './LiveEventsPage';

type Application = { _id: string; organization: string; evidenceUrl: string; status: string };
type Opportunity = { _id: string; title: string; description: string; sourceUrl: string };
type Notice = { _id: string; kind: string; read: boolean };
type HostedEvent = { id: string; title: string; status: string; registrationMode: string; nativeIntakeOpen: boolean };
type Comment = { _id: string; text: string };
type Entry = { _id: string; status: string; accountId: string };
type Report = { _id: string; eventId: string; reason: string };
type Mark = { opportunityId: string; kind: 'bookmark' | 'reaction'; title: string; sourceUrl: string };
const input = 'block w-full border border-light-outline-variant px-3 py-2';
const button = 'border border-light-outline-variant px-3 py-2 disabled:opacity-50';
const panel = 'grid gap-3 border border-light-outline-variant p-4';
const eventFields = [
  ['title', 'Event title'], ['description', 'Description'], ['sourceUrl', 'Official source URL'],
  ['eligibility', 'Eligibility'], ['city', 'City'], ['timeZone', 'Event time zone'],
  ['regOpenIso', 'Registration opens'], ['regCloseIso', 'Registration closes'],
  ['eventStartIso', 'Event starts'], ['eventEndIso', 'Event ends'],
  ['minTeamSize', 'Minimum team size'], ['maxTeamSize', 'Maximum team size'],
] as const;
const scheduleFields = eventFields.filter(([name]) => name.endsWith('Iso'));

function schedule(values: Record<string, FormDataEntryValue>) {
  return Object.fromEntries(scheduleFields.map(([name]) => [name, new Date(String(values[name])).toISOString()]));
}

export function LiveCommunityPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [discussion, setDiscussion] = useState<{ id: string; comments: Comment[] }>();
  const [marks, setMarks] = useState<Mark[]>([]);
  const [analytics, setAnalytics] = useState<{ id: string; participants: number; entries: number; teams: number }>();
  const [application, setApplication] = useState<Application>();
  const [pending, setPending] = useState<Application[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [hosted, setHosted] = useState<HostedEvent[]>([]);
  const [entries, setEntries] = useState<{ eventId: string; rows: Entry[] }>();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [mode, setMode] = useState('external');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadCommunity() {
    setOpportunities(await request<Opportunity[]>('/community/opportunities'));
  }
  useEffect(() => { void loadCommunity().catch(() => setMessage('Could not load community opportunities.')); }, []);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await work(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>, work: (values: Record<string, FormDataEntryValue>) => Promise<void>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void run(() => work(values));
  }
  async function loadHost() {
    const state = await request<Application>('/organizers/me');
    setApplication(state);
    setHosted(state.status === 'approved' ? await request<HostedEvent[]>('/host/events') : []);
  }

  return <div className="mx-auto grid max-w-3xl gap-5 px-5 py-10">
    <Link className="underline" to="/live-events">Back to live events</Link>
    <h1 className="text-2xl font-semibold">Community and hosting</h1>
    <p role="status">{message}</p>
    <section className={panel}>
      <h2 className="font-semibold">Shared opportunities</h2>
      <button className={button} disabled={busy} onClick={() => void run(async () => {
        setMarks(await request<Mark[]>('/me/community-marks'));
      })}>Load my bookmarks and reactions</button>
      {marks.filter((mark) => mark.kind === 'bookmark').map((mark) =>
        <a key={mark.opportunityId} className="underline" href={mark.sourceUrl}>{mark.title}</a>)}
      {opportunities.map((item) => <article key={item._id}>
        <a className="underline" href={item.sourceUrl}>{item.title}</a>
        <p>{item.description}</p>
        {(['bookmark', 'reaction'] as const).map((kind) => {
          const marked = marks.some((mark) => mark.kind === kind && mark.opportunityId === item._id);
          return <button key={kind} className={button} disabled={busy} onClick={() => void run(async () => {
            await request('/community/opportunities/' + item._id + '/' + kind, marked ? 'DELETE' : 'PUT');
            setMarks(await request<Mark[]>('/me/community-marks'));
          })}>{marked ? 'Remove ' + kind : 'Add ' + kind}</button>;
        })}
        <button className={button} disabled={busy} onClick={() => void run(async () => {
          setDiscussion({ id: item._id, comments: await request<Comment[]>('/community/opportunities/' + item._id + '/comments') });
        })}>Open discussion</button>
        {discussion?.id === item._id && <div className="grid gap-2">
          {discussion.comments.map((comment) => <p key={comment._id}>{comment.text}</p>)}
          <form className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
            const path = '/community/opportunities/' + item._id + '/comments';
            await request(path, 'POST', body);
            setDiscussion({ id: item._id, comments: await request<Comment[]>(path) });
          })}>
            <label>Comment<textarea className={input} name="text" required maxLength={1500} /></label>
            <button className={button} disabled={busy}>Post comment</button>
          </form>
        </div>}
      </article>)}
      <form className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
        await request('/community/opportunities', 'POST', body);
        await loadCommunity();
        setMessage('Opportunity shared.');
      })}>
        <label>Title<input name="title" className={input} required maxLength={120} /></label>
        <label>Official source<input name="sourceUrl" className={input} required type="url" /></label>
        <label>Description<textarea name="description" className={input} required maxLength={2000} /></label>
        <button className={button} disabled={busy}>Share opportunity</button>
      </form>
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Organizer access</h2>
      <button className={button} disabled={busy} onClick={() => void run(loadHost)}>Check organizer status</button>
      {application && <p>Application status: {application.status.replaceAll('_', ' ')}</p>}
      {application?.status === 'not_applied' && <form className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
        await request('/organizers/applications', 'POST', body);
        await loadHost();
      })}>
        <label>Organization<input name="organization" className={input} required maxLength={120} /></label>
        <label>Official evidence URL<input name="evidenceUrl" className={input} type="url" required /></label>
        <button className={button} disabled={busy}>Request approval</button>
      </form>}
      {application?.status === 'approved' && <form className="grid gap-2" onSubmit={(event) => submit(event, async (values) => {
        const body: Record<string, unknown> = { ...values, ...schedule(values) };
        body.minTeamSize = Number(values.minTeamSize);
        body.maxTeamSize = Number(values.maxTeamSize);
        await request('/host/events', 'POST', body);
        await loadHost();
        setMessage('Event published.');
      })}>
        {eventFields.map(([name, label]) => <label key={name}>{label}
          <input className={input} name={name} required={name !== 'city'}
            type={name.endsWith('Iso') ? 'datetime-local' : name.endsWith('Size') ? 'number' : 'text'}
            defaultValue={name === 'timeZone' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined} />
        </label>)}
        <label>Mode<select name="mode" className={input}><option>Online</option><option>Hybrid</option><option>In-person</option></select></label>
        <label>Registration<select name="registrationMode" className={input} value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="external">External registration</option><option value="native">HackAdda individual registration</option>
        </select></label>
        {mode === 'external' && <>
          <label>Registration URL<input name="registrationUrl" type="url" className={input} required /></label>
          <label>Registration site name<input name="registrationSiteName" className={input} required /></label>
        </>}
        <button className={button} disabled={busy}>Publish event</button>
      </form>}
      {hosted.map((event) => <div key={event.id} className="grid gap-2">
        <h3>{event.title} · {event.status}</h3>
        <button className={button} disabled={busy} onClick={() => void run(async () => {
          const result = await request<{ participants: number; entries: number; teams: number }>('/host/events/' + event.id + '/analytics');
          setAnalytics({ id: event.id, ...result });
        })}>View participation totals</button>
        {analytics?.id === event.id && <p>{analytics.participants} participants · {analytics.entries} entries · {analytics.teams} teams</p>}
        <button className={button} disabled={busy} onClick={() => void run(async () => {
          const rows = await request<Entry[]>('/host/events/' + event.id + '/registrations');
          setEntries({ eventId: event.id, rows });
        })}>View registrations</button>
        {entries?.eventId === event.id && <ul>{entries.rows.map((entry) =>
          <li key={entry._id}>{entry.accountId} · {entry.status}</li>)}</ul>}
        {event.status === 'published' && event.registrationMode === 'native' &&
          <button className={button} disabled={busy} onClick={() => void run(async () => {
            await request('/host/events/' + event.id + '/intake', 'PATCH', { open: !event.nativeIntakeOpen });
            await loadHost();
          })}>{event.nativeIntakeOpen ? 'Close registration intake' : 'Open registration intake'}</button>}
        {(event.status === 'published' || event.status === 'postponed') && <form className="grid gap-2"
          onSubmit={(form) => submit(form, async (body) => {
            await request('/host/events/' + event.id + '/schedule', 'PATCH', schedule(body));
            await loadHost();
            setMessage('Schedule saved.');
          })}>
          {scheduleFields.map(([name, label]) => <label key={name}>{label} (your local time)
            <input className={input} name={name} type="datetime-local" required />
          </label>)}
          <button className={button} disabled={busy}>Save schedule</button>
        </form>}
        {(event.status === 'published' || event.status === 'postponed') &&
          <form className="grid gap-2" onSubmit={(form) => submit(form, async (body) => {
            await request('/host/events/' + event.id, 'PATCH', body);
            await loadHost();
            setMessage('Announcement published.');
          })}>
            <label>Announcement title<input className={input} name="title" required maxLength={120} /></label>
            <label>Message<textarea className={input} name="body" required maxLength={2000} /></label>
            <label>Type<select className={input} name="kind"><option value="update">Update</option><option value="postponed">Postpone</option><option value="cancelled">Cancel</option></select></label>
            <button className={button} disabled={busy}>Publish announcement</button>
          </form>}
      </div>)}
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Notifications</h2>
      <button className={button} disabled={busy} onClick={() => void run(async () => {
        setNotices(await request<Notice[]>('/me/notifications'));
      })}>Load notifications</button>
      {notices.map((notice) => <p key={notice._id}>{notice.kind.replaceAll('_', ' ')}{notice.read ? '' : ' · Unread'}</p>)}
      {notices.some((notice) => !notice.read) && <button className={button} disabled={busy} onClick={() => void run(async () => {
        await request('/me/notifications/read', 'POST');
        setNotices(await request<Notice[]>('/me/notifications'));
      })}>Mark all read</button>}
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Operator review</h2>
      <form className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
        await request('/ops/accounts/' + encodeURIComponent(String(body.accountId)) + '/suspension',
          'PATCH', { suspended: body.action === 'suspend', reason: body.reason });
        setMessage('Account access updated.');
      })}>
        <label>Account ID<input className={input} name="accountId" required /></label>
        <label>Access action<select className={input} name="action">
          <option value="suspend">Suspend account</option><option value="restore">Restore account</option>
        </select></label>
        <label>Reason<input className={input} name="reason" required maxLength={500} /></label>
        <button className={button} disabled={busy}>Update account access</button>
      </form>
      <button className={button} disabled={busy} onClick={() => void run(async () => {
        setReports(await request<Report[]>('/ops/reports'));
      })}>Load event reports</button>
      {reports.map((item) => <form key={item._id} className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
        await request('/ops/reports/' + item._id + '/resolve', 'POST', body);
        setReports(await request<Report[]>('/ops/reports'));
      })}>
        <p>{item.eventId} · {item.reason}</p>
        <label>Action<select className={input} name="action"><option value="dismiss">Dismiss</option><option value="hide">Hide event</option></select></label>
        <label>Reason<input className={input} name="reason" required maxLength={500} /></label>
        <button className={button} disabled={busy}>Resolve report</button>
      </form>)}
      <button className={button} disabled={busy} onClick={() => void run(async () => {
        setPending(await request<Application[]>('/ops/organizers'));
      })}>Load pending organizer applications</button>
      {pending.map((item) => <form key={item._id} className="grid gap-2" onSubmit={(event) => submit(event, async (body) => {
        await request('/ops/organizers/' + item._id + '/decision', 'POST', body);
        setPending(await request<Application[]>('/ops/organizers'));
      })}>
        <a className="underline" href={item.evidenceUrl}>{item.organization}</a>
        <label>Decision<select className={input} name="decision"><option value="approved">Approve</option><option value="rejected">Reject</option></select></label>
        <label>Reason<input className={input} name="reason" required maxLength={500} /></label>
        <button className={button} disabled={busy}>Save decision</button>
      </form>)}
    </section>
  </div>;
}
