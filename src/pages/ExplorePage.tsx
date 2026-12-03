import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../context/AppContext';
import {
  getTeamRemainingSeats,
  isCutoffPassed,
  queryEvents,
  type ExploreFilters,
} from '../store/hackaddaStore';
import type { EventMode, HackathonEvent } from '../types/hackadda';

type ForcedState = 'auto' | 'loading' | 'no-results' | 'empty' | 'error';

const INITIAL_FILTERS: ExploreFilters = {
  query: '',
  mode: 'All',
  city: 'All cities',
  eligibility: 'Any student',
  timeline: 'upcoming',
  closingWithin72h: false,
  hasOpenTeamSeats: false,
  dateFilter: '',
};

export const ExplorePage: React.FC = () => {
  const { store } = useAppStore();
  const [filters, setFilters] = useState<ExploreFilters>(INITIAL_FILTERS);
  const [events, setEvents] = useState<HackathonEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDevStates, setShowDevStates] = useState(false);
  const [forcedState, setForcedState] = useState<ForcedState>('auto');
  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    queryEvents(filters).then((res) => {
      if (!active) return;
      setEvents(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [filters, store.events, store.teams, retrySeed]);

  const upcomingCount = store.events.filter(
    (e) => e.timelineBucket === 'upcoming' && e.status !== 'draft' && e.status !== 'hidden'
  ).length;
  const ongoingCount = store.events.filter(
    (e) => e.timelineBucket === 'ongoing' && e.status !== 'draft' && e.status !== 'hidden'
  ).length;
  const completedCount = store.events.filter(
    (e) => e.timelineBucket === 'completed' && e.status !== 'draft' && e.status !== 'hidden'
  ).length;

  const effectiveView: 'live' | 'loading' | 'no-results' | 'empty' | 'error' = (() => {
    if (forcedState !== 'auto') return forcedState;
    if (loading) return 'loading';
    if (events.length === 0) {
      const hasAnyFilter =
        filters.query.trim() !== '' ||
        filters.mode !== 'All' ||
        filters.city !== 'All cities' ||
        filters.eligibility !== 'Any student' ||
        filters.closingWithin72h ||
        filters.hasOpenTeamSeats ||
        filters.dateFilter !== '';
      return hasAnyFilter ? 'no-results' : 'empty';
    }
    return 'live';
  })();

  const clearFilters = () => {
    setForcedState('auto');
    setFilters(INITIAL_FILTERS);
  };

  const getOpenTeamCount = (eventId: string) =>
    store.teams.filter(
      (t) =>
        t.eventId === eventId &&
        t.status === 'recruiting' &&
        getTeamRemainingSeats(t) > 0 &&
        t.openings.some((o) => o.status === 'open' && !isCutoffPassed(o.cutoffIso))
    ).length;

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Page Title & Hidden Dev State Toggle */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-light-on-surface pb-6">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase mb-1.5">
            EVENT DIRECTORY · INDIA
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            Explore hackathons
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDevStates((prev) => !prev)}
            className="px-3 min-h-[40px] font-mono text-mono-sm border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:border-light-on-surface"
          >
            {showDevStates ? 'Hide state preview' : 'Preview directory states'}
          </button>
          {showDevStates && (
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Directory view state">
              {(['auto', 'loading', 'no-results', 'empty', 'error'] as ForcedState[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={forcedState === st}
                  onClick={() => setForcedState(st)}
                  className={`px-3 min-h-[40px] font-mono text-mono-sm border uppercase ${
                    forcedState === st
                      ? 'border-light-on-surface bg-light-on-surface text-light-inverse-on-surface'
                      : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface'
                  }`}
                >
                  {st === 'auto' ? 'LIVE' : st}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filters"
        className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <label className="md:col-span-10 flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">
              Search by event, organizer, theme, or tech
            </span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-[20px] text-light-outline absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={filters.query}
                onChange={(e) => {
                  setForcedState('auto');
                  setFilters((f) => ({ ...f, query: e.target.value }));
                }}
                placeholder="e.g., Deccan Civic, Cauvery, ML, FinTech"
                className="w-full pl-10 pr-4 py-2.5 min-h-[44px] bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-outline border border-light-outline-variant rounded-none font-body text-body-md focus:border-light-on-surface focus:ring-0"
              />
            </div>
          </label>

          <div className="md:col-span-2 flex items-center justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="w-full px-4 min-h-[44px] border border-light-outline-variant bg-light-surface-container-low hover:border-light-on-surface font-label text-label-md text-light-on-surface"
            >
              Clear filters
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Mode</span>
            <select
              value={filters.mode}
              onChange={(e) => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, mode: e.target.value as 'All' | EventMode }));
              }}
              className="w-full px-3 py-2 min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option value="All">All modes</option>
              <option value="In-person">In-person</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Online">Online</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Location</span>
            <select
              value={filters.city}
              onChange={(e) => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, city: e.target.value }));
              }}
              className="w-full px-3 py-2 min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option>All cities</option>
              <option>Bengaluru</option>
              <option>Pune</option>
              <option>Chennai</option>
              <option>Bhopal</option>
              <option>Pan-India</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Month</span>
            <select
              value={filters.dateFilter}
              onChange={(e) => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, dateFilter: e.target.value }));
              }}
              className="w-full px-3 py-2 min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option value="">Any month</option>
              <option value="2026-12">Dec 2026</option>
              <option value="2027-01">Jan 2027</option>
              <option value="2026-11">Nov 2026</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">Eligibility</span>
            <select
              value={filters.eligibility}
              onChange={(e) => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, eligibility: e.target.value }));
              }}
              className="w-full px-3 py-2 min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option>Any student</option>
              <option>Beginner-friendly</option>
              <option>UG / B.Tech only</option>
              <option>Inter-college</option>
            </select>
          </label>
        </div>

        {/* Event Window & Deadline Quick Filters */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
          <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Event timeline">
            <button
              type="button"
              aria-pressed={filters.timeline === 'upcoming'}
              onClick={() => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, timeline: 'upcoming' }));
              }}
              className={`px-gutter-sm min-h-[44px] font-mono text-mono-sm border ${
                filters.timeline === 'upcoming'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-on-surface'
              }`}
            >
              UPCOMING ({upcomingCount})
            </button>
            <button
              type="button"
              aria-pressed={filters.timeline === 'ongoing'}
              onClick={() => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, timeline: 'ongoing' }));
              }}
              className={`px-gutter-sm min-h-[44px] font-mono text-mono-sm border ${
                filters.timeline === 'ongoing'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-on-surface'
              }`}
            >
              ONGOING ({ongoingCount})
            </button>
            <button
              type="button"
              aria-pressed={filters.timeline === 'completed'}
              onClick={() => {
                setForcedState('auto');
                setFilters((f) => ({ ...f, timeline: 'completed' }));
              }}
              className={`px-gutter-sm min-h-[44px] font-mono text-mono-sm border ${
                filters.timeline === 'completed'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-on-surface'
              }`}
            >
              COMPLETED ({completedCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <label className="inline-flex items-center gap-gutter-xs min-h-[44px] font-label text-label-md text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={filters.closingWithin72h}
                onChange={(e) => {
                  setForcedState('auto');
                  setFilters((f) => ({ ...f, closingWithin72h: e.target.checked }));
                }}
                className="rounded-none border-light-outline text-light-primary focus:ring-0"
              />
              <span>Closing within 72h</span>
            </label>
            <label className="inline-flex items-center gap-gutter-xs min-h-[44px] font-label text-label-md text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasOpenTeamSeats}
                onChange={(e) => {
                  setForcedState('auto');
                  setFilters((f) => ({ ...f, hasOpenTeamSeats: e.target.checked }));
                }}
                className="rounded-none border-light-outline text-light-primary focus:ring-0"
              />
              <span>Has open team seats</span>
            </label>
          </div>
        </div>
      </section>

      {/* STATE: LIVE EVENT ROWS */}
      {effectiveView === 'live' && (
        <section aria-label="Event directory rows" className="flex flex-col gap-3">
          <div className="hidden lg:grid grid-cols-12 gap-5 px-6 py-3 border-y border-light-on-surface bg-light-surface-container-low font-mono text-mono-sm uppercase text-light-on-surface-variant">
            <div className="col-span-5">Event &amp; Organizer</div>
            <div className="col-span-2">Mode &amp; City</div>
            <div className="col-span-2">Reg. Cutoff (IST)</div>
            <div className="col-span-1">Teams</div>
            <div className="col-span-2 text-right">Action</div>
          </div>

          <div className="flex flex-col gap-4">
            {events.map((ev) => {
              const openTeams = getOpenTeamCount(ev.id);
              const isInactive =
                ev.status === 'closed' || ev.status === 'cancelled' || ev.status === 'postponed';

              return (
                <article
                  key={ev.id}
                  className={`grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 border border-light-outline-variant items-center transition-colors ${
                    isInactive
                      ? 'bg-light-surface-container-low/70'
                      : 'bg-light-surface-container-lowest hover:border-light-on-surface'
                  }`}
                >
                  <div className="lg:col-span-5 flex flex-col gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 border font-mono text-mono-sm uppercase ${
                          ev.sourceLabel === 'Official'
                            ? 'bg-light-surface-container text-light-on-surface border-light-on-surface'
                            : ev.sourceLabel === 'Curated'
                              ? 'bg-light-surface-container text-light-on-surface border-light-outline-variant'
                              : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {ev.sourceLabel === 'Official'
                            ? 'account_balance'
                            : ev.sourceLabel === 'Curated'
                              ? 'verified'
                              : 'group'}
                        </span>
                        {ev.sourceLabel.toUpperCase()}
                      </span>

                      {ev.status === 'closed' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-light-error-container text-light-on-error-container border border-light-error font-mono text-mono-sm uppercase">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            lock
                          </span>
                          CLOSED
                        </span>
                      )}
                      {ev.status === 'postponed' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-warning-container text-on-warning-container border border-warning font-mono text-mono-sm uppercase">
                          POSTPONED
                        </span>
                      )}
                      {ev.status === 'cancelled' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-light-error-container text-light-on-error-container border border-light-error font-mono text-mono-sm uppercase">
                          CANCELLED
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/events/${ev.id}`}
                      className={`font-headline text-headline-sm hover:text-light-primary ${
                        isInactive ? 'text-light-on-surface-variant' : 'text-light-on-surface'
                      }`}
                    >
                      {ev.title}
                    </Link>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {ev.organizer}
                      {ev.contributorName ? ` · Shared by ${ev.contributorName}` : ''} · {ev.eligibility}
                    </p>

                    <p className="font-mono text-mono-sm text-light-outline">
                      {ev.techTags.join(' · ')}
                    </p>
                  </div>

                  <div className="lg:col-span-2 flex flex-col gap-0.5">
                    <span className="font-label text-label-md text-light-on-surface">{ev.mode}</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">{ev.city}</span>
                  </div>

                  <div className="lg:col-span-2 flex flex-col gap-0.5">
                    <span
                      className={`font-mono text-mono-md font-semibold tabular-nums ${
                        ev.status === 'closed' || ev.status === 'cancelled'
                          ? 'text-light-error'
                          : ev.status === 'postponed'
                            ? 'text-warning'
                            : 'text-light-on-surface'
                      }`}
                    >
                      {ev.regCloseDisplay}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      Event: {ev.eventDatesDisplay}
                    </span>
                  </div>

                  <div className="lg:col-span-1 flex flex-col gap-0.5">
                    <span
                      className={`font-mono text-mono-md font-semibold tabular-nums ${
                        openTeams > 0 ? 'text-light-primary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {openTeams} open
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {ev.minTeamSize}–{ev.maxTeamSize} size
                    </span>
                  </div>

                  <div className="lg:col-span-2 flex items-center lg:justify-end">
                    <Link
                      to={`/events/${ev.id}`}
                      className={`inline-flex items-center justify-center px-5 min-h-[44px] font-label text-label-md whitespace-nowrap shrink-0 ${
                        isInactive || ev.status === 'completed'
                          ? 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-on-surface'
                          : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                      }`}
                    >
                      {isInactive || ev.status === 'completed' ? 'View archive' : 'Inspect event'}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* STATE: LOADING */}
      {effectiveView === 'loading' && (
        <section
          aria-label="Loading events"
          className="border border-light-outline-variant bg-light-surface-container-lowest divide-y divide-light-outline-variant"
        >
          <div className="p-gutter-md flex items-center justify-between">
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              LOADING EVENT DIRECTORY...
            </span>
          </div>
          {[1, 2, 3].map((row) => (
            <div key={row} className="p-gutter-md grid grid-cols-12 gap-gutter-md animate-pulse">
              <div className="col-span-5 h-5 bg-light-surface-container" />
              <div className="col-span-3 h-5 bg-light-surface-container" />
              <div className="col-span-4 h-5 bg-light-surface-container" />
            </div>
          ))}
        </section>
      )}

      {/* STATE: NO RESULTS */}
      {effectiveView === 'no-results' && (
        <section
          aria-label="No matching events"
          className="border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-md"
        >
          <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
            filter_alt_off
          </span>
          <div className="max-w-md flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              No events match these filters
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Try clearing your city or eligibility filter, or switch to Online mode to see pan-India hackathons.
            </p>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Clear all filters
          </button>
        </section>
      )}

      {/* STATE: EMPTY */}
      {effectiveView === 'empty' && (
        <section
          aria-label="No live events"
          className="border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-md"
        >
          <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
            event_busy
          </span>
          <div className="max-w-md flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              No upcoming hackathons published yet
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Organizers and reviewers are verifying upcoming listings. Check completed events or browse active teams.
            </p>
          </div>
          <Link
            to="/teams"
            className="inline-flex items-center px-gutter-md min-h-[44px] border border-light-on-surface bg-light-surface-container-lowest font-label text-label-lg"
          >
            Browse Team Builder
          </Link>
        </section>
      )}

      {/* STATE: ERROR */}
      {effectiveView === 'error' && (
        <section
          role="alert"
          aria-label="Search failed"
          className="border-2 border-light-error bg-light-error-container p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md"
        >
          <div className="flex items-start gap-gutter-sm">
            <span
              className="material-symbols-outlined text-[24px] text-light-on-error-container shrink-0"
              aria-hidden="true"
            >
              error
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-error-container">
                Could not load hackathons
              </h2>
              <p className="font-body text-body-md text-light-on-error-container">
                The directory timed out while fetching live IST cutoffs. Your filters are preserved.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setForcedState('auto');
              setRetrySeed((s) => s + 1);
            }}
            className="px-gutter-md min-h-[44px] bg-light-error text-light-on-error font-label text-label-md shrink-0"
          >
            Retry search
          </button>
        </section>
      )}
    </div>
  );
};
