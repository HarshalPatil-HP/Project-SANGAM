import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  addDiscussionComment,
  createDiscussionPost,
  submitCommunityOpportunity,
  toggleDiscussionReaction,
} from '../store/hackaddaStore';
import type { EventMode } from '../types/hackadda';

export const CommunityPage: React.FC = () => {
  const { store, currentUser } = useAppStore();

  // Sourced opportunity submission state
  const [title, setTitle] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [mode, setMode] = useState<EventMode>('Hybrid');
  const [city, setCity] = useState('Pune');
  const [regCloseDisplay, setRegCloseDisplay] = useState('23 Dec, 23:59 IST');
  const [eventDatesDisplay, setEventDatesDisplay] = useState('12–13 Jan 2027');
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    kind: 'ok' | 'err';
    text: string;
    matchedEventId?: string;
  } | null>(null);

  // Event discussions state
  const publicEvents = useMemo(
    () => store.events.filter((e) => e.status !== 'draft' && e.status !== 'hidden'),
    [store.events]
  );
  const [selectedEventId, setSelectedEventId] = useState<string>('ALL');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postEventId, setPostEventId] = useState<string>(publicEvents[0]?.id ?? 'ev-deccan-civic');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const visiblePosts = useMemo(
    () =>
      store.discussions.filter(
        (d) => !d.hidden && (selectedEventId === 'ALL' || d.eventId === selectedEventId)
      ),
    [store.discussions, selectedEventId]
  );

  async function handleSubmitOpportunity(e: React.FormEvent) {
    e.preventDefault();
    setSubmitResult(null);
    setSubmitting(true);
    const res = await submitCommunityOpportunity({
      title,
      organizer,
      sourceUrl,
      registrationUrl,
      mode,
      city,
      regCloseDisplay,
      eventDatesDisplay,
    });
    setSubmitting(false);
    if (!res.ok) {
      setSubmitResult({ kind: 'err', text: res.error || 'Submission failed.' });
      return;
    }
    setSubmitResult({
      kind: 'ok',
      text: res.message || 'Opportunity submitted.',
      matchedEventId: res.matchedEventId,
    });
    if (res.outcome === 'approved') {
      setTitle('');
      setOrganizer('');
      setSourceUrl('');
      setRegistrationUrl('');
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setPostError('');
    setPosting(true);
    const res = await createDiscussionPost(postEventId, postTitle, postBody);
    setPosting(false);
    if (!res.ok) {
      setPostError(res.error || 'Could not publish question.');
      return;
    }
    setPostTitle('');
    setPostBody('');
  }

  async function handleAddComment(postId: string) {
    const draft = commentDrafts[postId] || '';
    if (!draft.trim()) return;
    const res = await addDiscussionComment(postId, draft);
    if (res.ok) {
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    }
  }

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      <div className="border-b border-light-on-surface pb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-primary uppercase">
            ATTRIBUTABLE COMMUNITY SOURCING &amp; Q&amp;A
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Community Hub
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-2xl leading-relaxed">
            Share verified official hackathon sources so students can discover deadlines and build teams. Every event discussion stays anchored to a real competition.
          </p>
        </div>
        <Link
          to="/explore"
          className="px-5 min-h-[44px] inline-flex items-center border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md hover:border-light-on-surface"
        >
          Browse Event Directory
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Submit Sourced Opportunity + Ledger */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-mono-sm text-light-primary uppercase">
                SUBMIT OPPORTUNITY
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Share a sourced hackathon
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                Exact source URL matches link to the existing listing. New opportunities receive a Community label and link directly to Team Builder.
              </p>
            </div>

            {!currentUser ? (
              <div className="p-5 bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-4">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Sign in as a verified student member to submit sourced opportunities.
                </p>
                <Link
                  to={`/auth?returnTo=${encodeURIComponent('/community')}`}
                  className="self-start px-5 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
                >
                  Sign in to contribute
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmitOpportunity} className="flex flex-col gap-4">
                {submitResult && (
                  <div
                    role={submitResult.kind === 'err' ? 'alert' : 'status'}
                    className={`p-gutter-sm border font-body text-body-sm flex flex-col gap-2 ${
                      submitResult.kind === 'err'
                        ? 'border-light-error bg-light-error-container text-light-on-error-container'
                        : 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                    }`}
                  >
                    <span>{submitResult.text}</span>
                    {submitResult.matchedEventId && (
                      <div className="flex flex-wrap gap-gutter-sm">
                        <Link
                          to={`/events/${submitResult.matchedEventId}`}
                          className="font-label text-label-md underline"
                        >
                          Open event listing
                        </Link>
                        <Link
                          to={`/teams?event=${submitResult.matchedEventId}`}
                          className="font-label text-label-md underline"
                        >
                          Open in Team Builder
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Event title *</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Western Ghats Robotics Hack 2027"
                    className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Organizer / College *</span>
                  <input
                    type="text"
                    required
                    value={organizer}
                    onChange={(e) => setOrganizer(e.target.value)}
                    placeholder="e.g., Sahyadri Robotics Chapter"
                    className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Official source URL (HTTPS) *</span>
                  <input
                    type="url"
                    required
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://college.edu.in/hackathon"
                    className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">Official registration URL (HTTPS) *</span>
                  <input
                    type="url"
                    required
                    value={registrationUrl}
                    onChange={(e) => setRegistrationUrl(e.target.value)}
                    placeholder="https://college.edu.in/hackathon/register"
                    className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-md"
                  />
                </label>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Mode</span>
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as EventMode)}
                      className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    >
                      <option value="In-person">In-person</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Online">Online</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">City</span>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Cutoff (IST)</span>
                    <input
                      type="text"
                      value={regCloseDisplay}
                      onChange={(e) => setRegCloseDisplay(e.target.value)}
                      className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md">Event dates</span>
                    <input
                      type="text"
                      value={eventDatesDisplay}
                      onChange={(e) => setEventDatesDisplay(e.target.value)}
                      className="w-full px-gutter-sm min-h-[44px] border border-light-outline-variant rounded-none font-mono text-mono-sm"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg mt-gutter-xs"
                >
                  {submitting ? 'Checking source...' : 'Submit opportunity'}
                </button>
              </form>
            )}
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-3">
              Recent Submissions ({store.communitySubmissions.length})
            </h3>
            <div className="divide-y divide-light-outline-variant">
              {store.communitySubmissions.map((sub) => (
                <div key={sub.id} className="py-4 first:pt-1 last:pb-1 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-mono-sm">
                    <span
                      className={`px-2 py-0.5 uppercase ${
                        sub.status === 'approved'
                          ? 'bg-success-container text-on-success-container'
                          : sub.status === 'linked_existing'
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {sub.status.replace('_', ' ')}
                    </span>
                    <span className="text-light-outline">{sub.createdAtDisplay}</span>
                  </div>
                  <p className="font-title text-title-md text-light-on-surface">{sub.title}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    By {sub.submitterName} · {sub.organizer}
                  </p>
                  {sub.reviewNote && (
                    <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                      {sub.reviewNote}
                    </p>
                  )}
                  {sub.matchedEventId && (
                    <Link
                      to={`/events/${sub.matchedEventId}`}
                      className="font-label text-label-md text-light-primary underline self-start mt-1"
                    >
                      View event page
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Event-Specific Discussions */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-on-surface pb-3">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Event Discussions ({visiblePosts.length})
            </h2>
            <select
              aria-label="Filter discussions by event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="px-3 min-h-[44px] border border-light-outline-variant bg-light-surface-container-lowest rounded-none font-body text-body-md"
            >
              <option value="ALL">All events</option>
              {publicEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          {currentUser && (
            <form
              onSubmit={handleCreatePost}
              className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <h3 className="font-title text-title-md text-light-on-surface">
                Ask an event-specific question
              </h3>
              {postError && (
                <p role="alert" className="font-body text-body-sm text-light-error">
                  {postError}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <select
                  aria-label="Choose event for question"
                  value={postEventId}
                  onChange={(e) => setPostEventId(e.target.value)}
                  className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                >
                  {publicEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Question subject"
                  className="px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                />
              </div>
              <textarea
                rows={2}
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Ask about eligibility, hardware kits, travel reimbursement, or track rules."
                className="p-3 border border-light-outline-variant rounded-none font-body text-body-md"
              />
              <button
                type="submit"
                disabled={posting}
                className="self-start px-5 min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md"
              >
                {posting ? 'Posting...' : 'Post question'}
              </button>
            </form>
          )}

          <div className="flex flex-col gap-5">
            {visiblePosts.map((post) => {
              const ev = store.events.find((e) => e.id === post.eventId);
              const liked = currentUser ? post.likedByIds.includes(currentUser.id) : false;
              return (
                <article
                  key={post.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {ev && (
                      <Link
                        to={`/events/${ev.id}`}
                        className="font-mono text-mono-sm text-light-primary hover:underline"
                      >
                        {ev.title}
                      </Link>
                    )}
                    <span className="font-mono text-mono-sm text-light-outline">
                      {post.createdAtDisplay}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <h3 className="font-headline text-headline-sm text-light-on-surface">
                      {post.title}
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface leading-relaxed">{post.body}</p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      Posted by {post.authorName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-light-outline-variant">
                    <button
                      type="button"
                      disabled={!currentUser}
                      onClick={() => toggleDiscussionReaction(post.id)}
                      className={`px-4 min-h-[44px] border font-mono text-mono-sm inline-flex items-center gap-1.5 ${
                        liked
                          ? 'border-light-primary bg-light-secondary-container text-light-on-secondary-container'
                          : 'border-light-outline-variant bg-light-surface-container-lowest'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        thumb_up
                      </span>
                      <span>Helpful ({post.likedByIds.length})</span>
                    </button>

                    <Link
                      to={`/report?targetType=discussion&targetId=${post.id}&title=${encodeURIComponent(post.title)}`}
                      className="px-4 min-h-[44px] inline-flex items-center border border-light-outline-variant font-label text-label-md text-light-on-surface-variant hover:border-light-on-surface"
                    >
                      Report
                    </Link>
                  </div>

                  {post.comments.length > 0 && (
                    <div className="bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-2">
                      {post.comments.map((com) => (
                        <div key={com.id} className="text-body-sm font-body leading-relaxed">
                          <span className="font-semibold text-light-on-surface">
                            {com.authorName}:{' '}
                          </span>
                          <span className="text-light-on-surface-variant">{com.body}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {currentUser && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label={`Reply to ${post.title}`}
                        value={commentDrafts[post.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Add a helpful reply..."
                        className="flex-1 px-3 min-h-[44px] border border-light-outline-variant rounded-none font-body text-body-md"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(post.id)}
                        className="px-5 min-h-[44px] border border-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
                      >
                        Reply
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
