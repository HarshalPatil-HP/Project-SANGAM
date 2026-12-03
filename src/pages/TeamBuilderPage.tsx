import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SeatLegend, SeatMatrix } from '../components/SeatMatrix';
import { useAppStore } from '../context/AppContext';
import { getTeamRemainingSeats, queryTeams, type TeamFilters } from '../store/hackaddaStore';
import type { EventMode, Team } from '../types/hackadda';

export const TeamBuilderPage: React.FC = () => {
  const { store } = useAppStore();
  const [searchParams] = useSearchParams();

  const [filters, setFilters] = useState<TeamFilters>(() => ({
    eventId: searchParams.get('event') || 'ALL',
    skill: 'Any skill',
    mode: 'All',
    experience: 'Any level',
    exactlyOneSeatLeft: searchParams.get('oneSeat') === '1',
  }));

  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    queryTeams(filters).then((res) => {
      if (!active) return;
      setTeams(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [filters, store.teams, store.events]);

  const publishedEvents = store.events.filter((e) => e.status === 'published');

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-8 lg:py-12 flex flex-col gap-8 lg:gap-10">
      {/* Header + Create Team Action */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 border-b border-light-on-surface pb-6">
        <div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase mb-1.5">
            LIVE OPENINGS · SEAT &amp; SKILL-GAP MATRIX
          </p>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
            Team Builder
          </h1>
        </div>
        <Link
          to="/workspace"
          className="inline-flex items-center gap-2 px-5 min-h-[44px] bg-light-on-surface text-light-inverse-on-surface font-label text-label-lg hover:opacity-90 whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span>Create team &amp; post opening</span>
        </Link>
      </div>

      {/* Filters Bar */}
      <section
        aria-label="Opening filters"
        className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <label className="lg:col-span-2 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Event</span>
            <select
              value={filters.eventId}
              onChange={(e) => setFilters((f) => ({ ...f, eventId: e.target.value }))}
              className="w-full px-gutter-sm py-gutter-sm min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option value="ALL">All live events</option>
              {publishedEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Needed skill</span>
            <select
              value={filters.skill}
              onChange={(e) => setFilters((f) => ({ ...f, skill: e.target.value }))}
              className="w-full px-gutter-sm py-gutter-sm min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option>Any skill</option>
              <option>React / Frontend</option>
              <option>UI/UX (Figma)</option>
              <option>Python / ML</option>
              <option>Flutter</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Mode</span>
            <select
              value={filters.mode}
              onChange={(e) =>
                setFilters((f) => ({ ...f, mode: e.target.value as 'All' | EventMode }))
              }
              className="w-full px-gutter-sm py-gutter-sm min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option value="All">Any mode</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Online">Online</option>
              <option value="In-person">In-person</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Experience</span>
            <select
              value={filters.experience}
              onChange={(e) => setFilters((f) => ({ ...f, experience: e.target.value }))}
              className="w-full px-gutter-sm py-gutter-sm min-h-[44px] bg-light-surface-container-lowest border border-light-outline-variant rounded-none font-body text-body-md"
            >
              <option>Any level</option>
              <option>Beginner-friendly</option>
              <option>Intermediate</option>
            </select>
          </label>

          <div className="flex items-center">
            <label className="w-full min-h-[44px] px-gutter-sm py-gutter-xs border-2 border-light-primary bg-light-secondary-container/50 flex items-center gap-gutter-xs cursor-pointer">
              <input
                type="checkbox"
                checked={filters.exactlyOneSeatLeft}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, exactlyOneSeatLeft: e.target.checked }))
                }
                className="rounded-none border-light-primary text-light-primary focus:ring-0"
              />
              <span className="font-mono text-mono-sm text-light-on-secondary-container font-semibold uppercase">
                EXACTLY 1 SEAT LEFT
              </span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <SeatLegend />
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {loading ? 'Filtering...' : `${teams.length} matching ${teams.length === 1 ? 'team' : 'teams'}`}
          </span>
        </div>
      </section>

      {/* Team Openings Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-64 border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md animate-pulse"
            />
          ))}
        </div>
      ) : teams.length === 0 ? (
        <div className="border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
            group_off
          </span>
          <div className="max-w-md flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md">No open teams match these filters</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Note that teams with 2 remaining seats are excluded when "Exactly 1 seat left" is active, even if an individual posting asks for 1 seat.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setFilters({
                eventId: 'ALL',
                skill: 'Any skill',
                mode: 'All',
                experience: 'Any level',
                exactlyOneSeatLeft: false,
              })
            }
            className="px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <section aria-label="Matching team openings" className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {teams.map((team) => {
            const ev = store.events.find((e) => e.id === team.eventId);
            const remaining = getTeamRemainingSeats(team);
            const leader = team.members.find((m) => m.isLeader);
            const primaryOpening = team.openings.find((o) => o.status === 'open');
            const pendingCount = store.requests.filter(
              (r) => r.teamId === team.id && r.status === 'pending'
            ).length;

            return (
              <article
                key={team.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant p-6 lg:p-7 flex flex-col justify-between gap-5 hover:border-light-on-surface transition-colors"
              >
                <header className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
                  <div className="flex flex-col gap-1">
                    <p className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                      {ev?.title} · {ev?.mode} ({ev?.city})
                    </p>
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                      {team.name}
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 border font-mono text-mono-sm uppercase tabular-nums shrink-0 ${
                      remaining === 1
                        ? 'bg-warning-container text-on-warning-container border-warning'
                        : 'bg-light-secondary-container text-light-on-secondary-container border-light-primary'
                    }`}
                  >
                    {remaining === 1 && (
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        priority_high
                      </span>
                    )}
                    {remaining === 1 ? '1 SEAT LEFT' : `${remaining} SEATS LEFT`}
                  </span>
                </header>

                {/* Seat Matrix */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md">
                      Roster ({team.members.length}/{team.targetSize} filled)
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface font-semibold tabular-nums">
                      Cutoff: {primaryOpening?.cutoffDisplay ?? ev?.regCloseDisplay}
                    </span>
                  </div>
                  <SeatMatrix team={team} pendingRequestCount={pendingCount} />
                </div>

                {/* Skill Gap */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-light-surface-container-low border border-light-outline-variant">
                  <div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase block mb-1">
                      TEAM HAS
                    </span>
                    <span className="font-mono text-mono-md text-light-on-surface">
                      {team.representedSkills.join(', ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-mono-sm text-light-primary uppercase block mb-1">
                      STILL NEEDS
                    </span>
                    <span className="font-mono text-mono-md text-light-primary font-semibold">
                      {team.missingSkills.join(', ') || 'See opening'}
                    </span>
                  </div>
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-light-outline-variant">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Leader: {leader?.name ?? 'Captain'} ·{' '}
                    {primaryOpening?.experience ?? 'Beginner-friendly'}
                  </span>
                  <Link
                    to={`/teams/${team.id}`}
                    className="inline-flex items-center px-gutter-md min-h-[44px] bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0"
                  >
                    Apply to {primaryOpening?.neededSkill.split(' ')[0] ?? 'open'} seat
                  </Link>
                </footer>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
