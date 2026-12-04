import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScrollReveal } from '../components/ScrollReveal';
import { request } from './LiveEventsPage';
import type { HackathonEvent } from '../types/hackadda';
type PublicTeam = { _id: string; eventId: string; name: string; capacity: number; occupied: number };
type LiveEvent = HackathonEvent & { timeZone?: string };

type BranchKey = 'participant' | 'leader' | 'organizer';

const BRANCH_DATA: Record<
  BranchKey,
  {
    label: string;
    kicker: string;
    headline: string;
    summary: string;
    steps: {
      code: string;
      title: string;
      detail: string;
      statusTag: string;
      to: string;
      cta: string;
    }[];
  }
> = {
  participant: {
    label: 'Solo Participant',
    kicker: 'PATH 01 · FILL THE LAST SEAT',
    headline: 'Filter 1-seat-left teams and unlock private team chat only after acceptance.',
    summary:
      'Compare exact skill gaps, submit one focused introduction before the IST cutoff, and keep one active team per event.',
    steps: [
      {
        code: '01A',
        title: 'Inspect verified event in IST',
        detail: 'Check Official, Curated, or Community source links and the exact registration cutoff.',
        statusTag: 'SOURCE VERIFIED',
        to: '/explore',
        cta: 'Open Explore',
      },
      {
        code: '01B',
        title: 'Filter teams with 1 seat left',
        detail: 'Teams with 2 open capacity are excluded even if one posting asks for 1 seat.',
        statusTag: '1 SEAT LEFT',
        to: '/teams?oneSeat=1',
        cta: 'Filter 1-seat teams',
      },
      {
        code: '01C',
        title: 'Apply & unlock team link',
        detail: 'Accepted decision unlocks the team coordination URL and auto-closes competing requests.',
        statusTag: 'LINK UNLOCKED',
        to: '/teams/team-kinetix',
        cta: 'Inspect Kinetix Labs',
      },
    ],
  },
  leader: {
    label: 'Team Leader',
    kicker: 'PATH 02 · RECRUIT WITHOUT OVERFILL',
    headline: 'Publish bounded role openings and decide the final seat once.',
    summary:
      'Advertise only seats left in your target roster. Concurrent decisions never overfill your team capacity.',
    steps: [
      {
        code: '02A',
        title: 'Create event-bound team',
        detail: 'Pick target size within official event bounds and list what your team already has.',
        statusTag: 'BOUNDED ROSTER',
        to: '/workspace',
        cta: 'Open Leader Workspace',
      },
      {
        code: '02B',
        title: 'Publish or pause openings',
        detail: 'Allocated seats across open postings stay strictly within remaining team capacity.',
        statusTag: 'CAPACITY GUARD',
        to: '/workspace',
        cta: 'Manage openings',
      },
      {
        code: '02C',
        title: 'Decide & protect last seat',
        detail: 'Accepting consumes one seat, closes filled roles, and flags concurrent conflicts safely.',
        statusTag: 'NO OVERFILL',
        to: '/workspace',
        cta: 'Test last-seat decision',
      },
    ],
  },
  organizer: {
    label: 'Community & Host',
    kicker: 'PATH 03 · AUTHORITATIVE LISTINGS',
    headline: 'Keep every college deadline accurate from community tip to host announcement.',
    summary:
      'Contributors share verifiable event URLs while verified college hosts publish schedules, announcements, and entries.',
    steps: [
      {
        code: '03A',
        title: 'Submit sourced opportunity',
        detail: 'Normalized HTTPS source links automatically route duplicates back to the canonical event.',
        statusTag: 'COMMUNITY SOURCE',
        to: '/community',
        cta: 'Open Community',
      },
      {
        code: '03B',
        title: 'Publish & announce changes',
        detail: 'Approved hosts update IST schedules, postpone with dates-pending, or manage direct entries.',
        statusTag: 'OFFICIAL HOST',
        to: '/host',
        cta: 'Open Host Tools',
      },
      {
        code: '03C',
        title: 'Report & resolve stale info',
        detail: 'Members flag wrong cutoffs; reviewers verify official evidence and update the public record.',
        statusTag: 'ACCURACY CHECK',
        to: '/report',
        cta: 'File a report',
      },
    ],
  },
};

export const LandingPage: React.FC = () => {
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [teams, setTeams] = useState<PublicTeam[]>([]);
  const [loadError, setLoadError] = useState('');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const flowSectionRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ dx: 0, dy: 0 });
  const [scrollDepth, setScrollDepth] = useState(0);
  const [flowProgress, setFlowProgress] = useState(0.35);
  const [activeBranch, setActiveBranch] = useState<BranchKey>('participant');

  const liveEvents = events.filter((event) => event.status === 'published').slice(0, 3);
  const oneSeatTeams = teams.filter((team) => team.capacity - team.occupied === 1).slice(0, 2);

  const openEventsCount = events.filter((event) => event.status === 'published').length;
  const oneSeatTeamsCount = teams.filter((team) => team.capacity - team.occupied === 1).length;
  useEffect(() => {
    let active = true;
    Promise.all([request<{ items: LiveEvent[] }>('/events?limit=50'), request<PublicTeam[]>('/teams')])
      .then(([catalogue, roster]) => { if (active) { setEvents(catalogue.items); setTeams(roster); } })
      .catch(() => { if (active) setLoadError('Live opportunities could not be loaded. Please try Explore again.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFlowProgress(1);
      return;
    }

    const onScroll = () => {
      const y = window.scrollY;
      setScrollDepth(Math.min(1, y / 520));

      if (flowSectionRef.current) {
        const rect = flowSectionRef.current.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const raw = (vh * 0.85 - rect.top) / (rect.height * 0.7);
        setFlowProgress(Math.max(0.2, Math.min(1, raw)));
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleStageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.innerWidth < 1024 || !stageRef.current) return;
    const r = stageRef.current.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * 6;
    setTilt({ dx, dy });
  };

  const currentBranch = BRANCH_DATA[activeBranch];
  const trunkStrokeOffset = Math.round((1 - flowProgress) * 180);
  const branchStrokeOffset = Math.round((1 - Math.max(0, (flowProgress - 0.18) / 0.82)) * 220);

  return (
    <div className="max-w-[1280px] w-full mx-auto px-5 sm:px-8 py-10 lg:py-16 flex flex-col gap-16 lg:gap-24">
      {loadError && <p role="status">{loadError}</p>}
      {/* SECTION 1: HERO + 3D LAYERED SHOWCASE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center border-b border-light-on-surface pb-14 lg:pb-20">
        <div className="lg:col-span-6 flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3 font-mono text-mono-sm uppercase text-light-on-surface-variant">
            <span className="px-3 py-1 bg-light-surface-container border border-light-outline-variant text-light-on-surface">
              INDIAN COLLEGE HACKATHONS
            </span>
            <span className="px-3 py-1 bg-light-secondary-container text-light-on-secondary-container border border-light-primary">
              {openEventsCount} LIVE EVENTS · {oneSeatTeamsCount} WITH 1 SEAT LEFT
            </span>
          </div>

          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            Find a team that needs your exact skill before the cutoff.
          </h1>

          <p className="font-body text-body-lg leading-relaxed text-light-on-surface-variant max-w-prose text-pretty">
            HackAdda brings verified hackathon deadlines, open team seats, and skill gaps together—so students stop chasing stale posters and captains never promise the last seat twice.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors"
            >
              <span>Explore hackathons</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
            <Link
              to="/teams?oneSeat=1"
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] border border-light-on-surface bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low transition-colors"
            >
              <span>Filter 1-seat-left teams</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t border-light-outline-variant font-mono text-mono-sm">
            <div>
              <span className="text-light-on-surface-variant block">ONE TEAM PER EVENT</span>
              <span className="text-light-on-surface font-semibold mt-0.5 block">No double-booking</span>
            </div>
            <div>
              <span className="text-light-on-surface-variant block">SOURCE LABELS</span>
              <span className="text-light-primary font-semibold mt-0.5 block">Official / Curated</span>
            </div>
            <div>
              <span className="text-light-on-surface-variant block">DEADLINES</span>
              <span className="text-light-on-surface font-semibold mt-0.5 block">Always in IST</span>
            </div>
          </div>
        </div>

        {/* 3D Isometric-Layered UI Showcase */}
        <div
          ref={stageRef}
          onMouseMove={handleStageMove}
          onMouseLeave={() => setTilt({ dx: 0, dy: 0 })}
          className="lg:col-span-6 stage-3d-wrap py-4 flex flex-col gap-5"
        >
          {/* Back 3D Plane: Event Telemetry */}
          <div
            style={{
              transform:
                typeof window !== 'undefined' && window.innerWidth >= 1024
                  ? `rotateX(${10 - tilt.dy - scrollDepth * 4}deg) rotateY(${-14 + tilt.dx}deg) translateZ(${-36 - scrollDepth * 16}px)`
                  : undefined,
              transition: 'transform 180ms ease-out',
            }}
            className="plane-3d-back bg-light-surface-container-low border border-light-on-surface p-5 lg:ml-10"
          >
            <div className="flex items-center justify-between gap-3 border-b border-light-outline-variant pb-2 mb-3">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-light-surface-container text-light-on-surface border border-light-on-surface font-mono text-mono-sm">
                OFFICIAL · DIT PUNE
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface font-semibold tabular-nums">
                14 Dec, 23:59 IST
              </span>
            </div>
            <p className="font-headline text-headline-sm text-light-on-surface">
              Deccan Civic Hack 2026 — AI Track
            </p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant mt-1">
              Hybrid · Pune + Remote · Size 2–4
            </p>
          </div>

          {/* Middle 3D Plane: Seat Matrix & Skill Gap */}
          <div
            style={{
              transform:
                typeof window !== 'undefined' && window.innerWidth >= 1024
                  ? `rotateX(${10 - tilt.dy - scrollDepth * 3}deg) rotateY(${-14 + tilt.dx}deg) translateZ(0px)`
                  : undefined,
              transition: 'transform 180ms ease-out',
            }}
            className="plane-3d-mid bg-light-surface-container-lowest border-2 border-light-on-surface p-5 lg:mr-6 relative z-10"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                  TEAM SEAT MATRIX
                </span>
                <h2 className="font-headline text-headline-md mt-0.5">Kinetix Labs</h2>
              </div>
              <span className="px-3 py-1 bg-warning-container text-on-warning-container border border-warning font-mono text-mono-sm tabular-nums">
                1 SEAT LEFT
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-mono-sm mb-4">
              <div className="border border-light-on-surface bg-light-surface-container p-2 flex items-center gap-1.5">
                <span className="w-2 h-2 bg-light-on-surface shrink-0" />
                <span className="truncate">ML</span>
              </div>
              <div className="border border-light-on-surface bg-light-surface-container p-2 flex items-center gap-1.5">
                <span className="w-2 h-2 bg-light-on-surface shrink-0" />
                <span className="truncate">BE</span>
              </div>
              <div className="border border-light-on-surface bg-light-surface-container p-2 flex items-center gap-1.5">
                <span className="w-2 h-2 bg-light-on-surface shrink-0" />
                <span className="truncate">ASR</span>
              </div>
              <div className="border-2 border-dashed border-light-primary bg-light-secondary-container/60 p-2 flex items-center gap-1.5">
                <span className="w-2 h-2 border border-light-primary shrink-0" />
                <span className="truncate font-semibold">UI/UX</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3 bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm">
              <div>
                <span className="text-light-on-surface-variant">HAS:</span> Python, FastAPI
              </div>
              <div className="text-light-primary font-semibold">
                <span>NEEDS:</span> React, Figma
              </div>
            </div>
          </div>

          {/* Front 3D Plane: Decision & Private Coordination */}
          <div
            style={{
              transform:
                typeof window !== 'undefined' && window.innerWidth >= 1024
                  ? `rotateX(${10 - tilt.dy - scrollDepth * 2}deg) rotateY(${-14 + tilt.dx}deg) translateZ(${36 + scrollDepth * 14}px)`
                  : undefined,
              transition: 'transform 180ms ease-out',
            }}
            className="plane-3d-front bg-success-container border-2 border-success p-5 lg:ml-14 relative z-20"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[20px] text-on-success-container"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span className="font-mono text-mono-sm text-on-success-container font-semibold uppercase">
                  ACCEPTED · SEAT FILLED (4/4)
                </span>
              </div>
              <span className="font-mono text-mono-sm text-on-success-container tabular-nums">
                19:10 IST
              </span>
            </div>
            <p className="font-body text-body-sm text-on-success-container mt-2">
              Team-only link unlocked:{' '}
              <span className="font-mono font-semibold break-all">
                https://discord.gg/kinetix-deccan-hack
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: SCROLL-TRIGGERED TRUST & GUARDRAILS SHOWCASE */}
      <section aria-label="Why HackAdda works" className="flex flex-col gap-8">
        <ScrollReveal>
          <div className="max-w-2xl flex flex-col gap-2">
            <span className="font-mono text-mono-sm text-light-primary uppercase">
              BUILT FOR CLARITY · NO NOISE
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Every rule that prevents dead-end group chats, built directly into the flow.
            </h2>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <ScrollReveal delayMs={0}>
            <article className="h-full bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between font-mono text-mono-sm">
                  <span className="px-2.5 py-1 bg-warning-container text-on-warning-container border border-warning uppercase">
                    SEAT INTEGRITY
                  </span>
                  <span className="text-light-on-surface-variant">01</span>
                </div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Exact 1-seat filter, zero ambiguity
                </h3>
                <p className="font-body text-body-md leading-relaxed text-light-on-surface-variant">
                  A team with 2 open seats stays excluded when you filter for 1 seat left—even if one role asks for a single person. Filled, pending, and open seats stay visually distinct.
                </p>
              </div>
              <Link
                to="/teams?oneSeat=1"
                className="font-label text-label-md text-light-primary hover:underline inline-flex items-center gap-1 min-h-[44px]"
              >
                <span>Try 1-seat filter</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </article>
          </ScrollReveal>

          <ScrollReveal delayMs={120}>
            <article className="h-full bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between font-mono text-mono-sm">
                  <span className="px-2.5 py-1 bg-light-secondary-container text-light-on-secondary-container border border-light-primary uppercase">
                    RACE GUARD
                  </span>
                  <span className="text-light-on-surface-variant">02</span>
                </div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  The last seat can only be filled once
                </h3>
                <p className="font-body text-body-md leading-relaxed text-light-on-surface-variant">
                  When two decisions compete for the final vacancy, the first win locks the roster and closes impacted requests with a clear reason—never overfilling the team.
                </p>
              </div>
              <Link
                to="/workspace"
                className="font-label text-label-md text-light-primary hover:underline inline-flex items-center gap-1 min-h-[44px]"
              >
                <span>Open Leader Workspace</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </article>
          </ScrollReveal>

          <ScrollReveal delayMs={240}>
            <article className="h-full bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between font-mono text-mono-sm">
                  <span className="px-2.5 py-1 bg-light-surface-container text-light-on-surface border border-light-on-surface uppercase">
                    VERIFIED IST
                  </span>
                  <span className="text-light-on-surface-variant">03</span>
                </div>
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Source-attributed deadlines in IST
                </h3>
                <p className="font-body text-body-md leading-relaxed text-light-on-surface-variant">
                  Every competition displays whether it is Official, Curated, or Community-sourced, enforces exclusive IST cutoffs, and warns that joining a team never registers you automatically.
                </p>
              </div>
              <Link
                to="/explore"
                className="font-label text-label-md text-light-primary hover:underline inline-flex items-center gap-1 min-h-[44px]"
              >
                <span>Inspect live cutoffs</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </article>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 3: SCROLLABLE BRANCHING WORKFLOW SHOWCASE */}
      <ScrollReveal>
        <section
          ref={flowSectionRef}
          aria-label="Scrollable branching workflow showcase"
          className="border border-light-on-surface bg-light-surface-container-lowest p-6 lg:p-10 flex flex-col gap-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-light-outline-variant pb-6">
            <div className="max-w-2xl">
              <p className="font-mono text-mono-sm text-light-primary uppercase">
                SCROLL-DRIVEN BRANCHING FLOW · LIVE ROUTING
              </p>
              <h2 className="font-headline text-headline-lg text-light-on-surface text-balance mt-1">
                One verified event record branches into every student and host workflow.
              </h2>
            </div>

            {/* Branch Switcher Tabs */}
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Workflow branch selector"
            >
              {(Object.keys(BRANCH_DATA) as BranchKey[]).map((key) => {
                const active = activeBranch === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveBranch(key)}
                    className={`px-4 min-h-[44px] font-mono text-mono-sm border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-light-on-surface text-light-inverse-on-surface border-light-on-surface'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-on-surface'
                    }`}
                  >
                    {BRANCH_DATA[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 5 Cols: Animated Scroll Trunk -> 3-Branch SVG Graph */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <div
                className="border-2 border-light-on-surface bg-light-surface-container-low p-6"
                style={{
                  transform: `perspective(1000px) rotateX(${(1 - flowProgress) * 5}deg) translateY(${(1 - flowProgress) * 12}px)`,
                  transition: 'transform 160ms ease-out',
                }}
              >
                <div className="flex items-center justify-between font-mono text-mono-sm mb-2">
                  <span className="text-light-primary font-semibold uppercase">
                    CANONICAL EVENT TRUNK
                  </span>
                  <span className="tabular-nums text-light-on-surface-variant">
                    FLOW {Math.round(flowProgress * 100)}%
                  </span>
                </div>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Deccan Civic Hack 2026 — AI Track
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  OFFICIAL · DIT Pune · Cutoff 14 Dec, 23:59 IST
                </p>
                <div className="mt-4 h-1.5 w-full bg-light-surface-container border border-light-outline-variant">
                  <div
                    className="h-full bg-light-primary transition-all duration-150"
                    style={{ width: `${Math.round(flowProgress * 100)}%` }}
                  />
                </div>
              </div>

              <div className="border border-light-outline-variant bg-light-surface p-5">
                <svg
                  viewBox="0 0 360 150"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Branching workflow diagram from event trunk to participant, leader, and organizer paths"
                >
                  <path
                    d="M 180 6 L 180 48 M 60 48 L 300 48 M 60 48 L 60 112 M 180 48 L 180 112 M 300 48 L 300 112"
                    fill="none"
                    stroke="#D6D1C6"
                    strokeWidth="2"
                  />
                  <path
                    d="M 180 6 L 180 48"
                    fill="none"
                    stroke="#006A63"
                    strokeWidth="3"
                    strokeDasharray="180"
                    strokeDashoffset={trunkStrokeOffset}
                  />
                  <path
                    d={
                      activeBranch === 'participant'
                        ? 'M 180 48 L 60 48 L 60 112'
                        : activeBranch === 'leader'
                          ? 'M 180 48 L 180 112'
                          : 'M 180 48 L 300 48 L 300 112'
                    }
                    fill="none"
                    stroke="#006A63"
                    strokeWidth="3"
                    strokeDasharray="220"
                    strokeDashoffset={branchStrokeOffset}
                  />
                  {[
                    { key: 'participant' as BranchKey, x: 60, label: 'PARTICIPANT' },
                    { key: 'leader' as BranchKey, x: 180, label: 'LEADER' },
                    { key: 'organizer' as BranchKey, x: 300, label: 'ORGANIZER' },
                  ].map((node) => {
                    const isSelected = activeBranch === node.key;
                    return (
                      <g
                        key={node.key}
                        onClick={() => setActiveBranch(node.key)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={node.x - 46}
                          y={112}
                          width={92}
                          height={30}
                          fill={isSelected ? '#006A63' : '#FFFFFF'}
                          stroke={isSelected ? '#006A63' : '#1F1B17'}
                          strokeWidth={isSelected ? 2 : 1}
                        />
                        <text
                          x={node.x}
                          y={131}
                          textAnchor="middle"
                          fill={isSelected ? '#FFFFFF' : '#1F1B17'}
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                          fontWeight="600"
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-3 leading-relaxed">
                  Scroll or select a branch to see how HackAdda separates public discovery, private coordination, and organizer authority.
                </p>
              </div>
            </div>

            {/* Right 7 Cols: Stepped Branch Cards */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <div className="border-b border-light-outline-variant pb-4">
                <span className="font-mono text-mono-sm text-light-primary uppercase">
                  {currentBranch.kicker}
                </span>
                <h3 className="font-headline text-headline-md text-light-on-surface mt-1">
                  {currentBranch.headline}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant mt-2 leading-relaxed">
                  {currentBranch.summary}
                </p>
              </div>

              <div className="flex flex-col gap-4">
                {currentBranch.steps.map((step, index) => {
                  const revealThreshold = index * 0.24;
                  const unlocked = flowProgress >= revealThreshold;
                  return (
                    <article
                      key={step.code}
                      style={{
                        transform: unlocked
                          ? 'translateX(0px) translateY(0px)'
                          : 'translateX(14px) translateY(6px)',
                        opacity: unlocked ? 1 : 0.55,
                        transition:
                          'transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 260ms ease',
                      }}
                      className={`border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5 ${
                        index === 2 && unlocked
                          ? 'border-2 border-light-primary bg-light-secondary-container/30'
                          : 'border-light-on-surface bg-light-surface-container-lowest'
                      }`}
                    >
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 font-mono text-mono-sm">
                          <span className="text-light-primary font-semibold">{step.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-light-on-surface-variant">{step.statusTag}</span>
                        </div>
                        <h4 className="font-headline text-headline-sm text-light-on-surface">
                          {step.title}
                        </h4>
                        <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                          {step.detail}
                        </p>
                      </div>
                      <Link
                        to={step.to}
                        className="inline-flex items-center justify-center px-5 min-h-[44px] border border-light-on-surface bg-light-surface-container-lowest hover:bg-light-on-surface hover:text-light-inverse-on-surface font-label text-label-md whitespace-nowrap shrink-0 transition-colors"
                      >
                        {step.cta} →
                      </Link>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* SECTION 4: LIVE SNAPSHOT — FEATURED EVENTS & 1-SEAT TEAMS */}
      <section aria-label="Live opportunities preview" className="flex flex-col gap-8">
        <ScrollReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-light-on-surface pb-4">
            <div>
              <span className="font-mono text-mono-sm text-light-primary uppercase">
                LIVE DIRECTORY PREVIEW
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-surface mt-1">
                Active events &amp; teams needing one more builder
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/explore"
                className="font-label text-label-md text-light-primary hover:underline min-h-[44px] inline-flex items-center"
              >
                All events →
              </Link>
              <Link
                to="/teams?oneSeat=1"
                className="font-label text-label-md text-light-on-surface hover:underline min-h-[44px] inline-flex items-center"
              >
                All 1-seat teams →
              </Link>
            </div>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Live Events Column */}
          <ScrollReveal delayMs={60} className="lg:col-span-6 flex flex-col gap-4">
            <h3 className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              UPCOMING CUTOFFS (IST)
            </h3>
            <div className="border border-light-outline-variant bg-light-surface-container-lowest divide-y divide-light-outline-variant">
              {liveEvents.map((ev) => (
                <div key={ev.id} className="p-5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3 font-mono text-mono-sm">
                    <span className="px-2 py-0.5 bg-light-surface-container border border-light-outline-variant uppercase">
                      {ev.sourceLabel}
                    </span>
                    <span className="font-semibold text-light-primary tabular-nums">
                      Closes {new Date(ev.regCloseIso).toLocaleString('en-IN', { timeZone: ev.timeZone || 'Asia/Kolkata' })}
                    </span>
                  </div>
                  <Link
                    to={`/events/${ev.id}`}
                    className="font-headline text-headline-sm text-light-on-surface hover:text-light-primary"
                  >
                    {ev.title}
                  </Link>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {ev.organizer} · {ev.mode} ({ev.city}) · Team {ev.minTeamSize}–{ev.maxTeamSize}
                  </p>
                </div>
              ))}
            </div>
          </ScrollReveal>

          {/* 1-Seat Teams Column */}
          <ScrollReveal delayMs={160} className="lg:col-span-6 flex flex-col gap-4">
            <h3 className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              TEAMS WITH EXACTLY 1 SEAT LEFT
            </h3>
            <div className="flex flex-col gap-5">
              {oneSeatTeams.map((team) => {
                const ev = events.find((event) => event.id === team.eventId);
                return (
                  <article
                    key={team._id}
                    className="bg-light-surface-container-lowest border border-light-on-surface p-5 flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                          {ev?.title}
                        </span>
                        <h4 className="font-headline text-headline-sm text-light-on-surface mt-0.5">
                          {team.name}
                        </h4>
                      </div>
                      <span className="px-2.5 py-1 bg-warning-container text-on-warning-container border border-warning font-mono text-mono-sm shrink-0">
                        1 SEAT LEFT
                      </span>
                    </div>
                    <p className="font-mono text-mono-sm">{team.occupied} of {team.capacity} seats filled</p>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                      <span className="font-mono text-mono-sm text-light-primary font-semibold">
                        Review the team's open roles
                      </span>
                      <Link
                        to={`/teams/${team._id}`}
                        className="px-4 min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
                      >
                        Inspect &amp; apply
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 5: THREE-STEP HORIZONTAL STRIP */}
      <section aria-label="How HackAdda works" className="flex flex-col gap-6">
        <ScrollReveal>
          <h2 className="font-headline text-headline-lg text-light-on-surface">How it works</h2>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-light-on-surface pt-6">
          {[
            {
              step: 'STEP 1',
              title: 'Find a team',
              body: 'Browse verified events in IST, filter teams with one seat left, and inspect their exact skill gap before applying.',
              to: '/teams?oneSeat=1',
              cta: 'Open Team Builder →',
              delay: 0,
            },
            {
              step: 'STEP 2',
              title: 'Apply',
              body: 'Send a focused introduction for an open role before the registration cutoff. Track or withdraw anytime from your dashboard.',
              to: '/teams/team-kinetix',
              cta: 'View sample team →',
              delay: 110,
            },
            {
              step: 'STEP 3',
              title: 'Get a decision',
              body: 'Once accepted, your team-only coordination link unlocks immediately and you can complete event registration on the host site.',
              to: '/dashboard',
              cta: 'Open My Dashboard →',
              delay: 220,
            },
          ].map((item) => (
            <ScrollReveal key={item.step} delayMs={item.delay}>
              <article className="h-full bg-light-surface-container-lowest border border-light-on-surface p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-2">
                  <span className="font-mono text-mono-sm text-light-primary font-semibold uppercase">
                    {item.step}
                  </span>
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    {item.title}
                  </h3>
                  <p className="font-body text-body-md leading-relaxed text-light-on-surface-variant">
                    {item.body}
                  </p>
                </div>
                <Link
                  to={item.to}
                  className="inline-flex items-center min-h-[44px] font-label text-label-md text-light-primary hover:underline"
                >
                  {item.cta}
                </Link>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* SECTION 6: CLOSING ACTION BAND */}
      <ScrollReveal>
        <section className="bg-light-inverse-surface text-light-inverse-on-surface p-8 lg:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-mono-sm text-light-inverse-primary uppercase">
              READY FOR THE NEXT DEADLINE
            </p>
            <h2 className="font-headline text-headline-lg">
              Pick an event or fill a remaining seat now.
            </h2>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link
              to="/explore"
              className="inline-flex items-center min-h-[46px] px-6 py-3 bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Explore events
            </Link>
            <Link
              to="/teams"
              className="inline-flex items-center min-h-[46px] px-6 py-3 border border-light-inverse-on-surface text-light-inverse-on-surface font-label text-label-lg"
            >
              Browse Team Builder
            </Link>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
};
