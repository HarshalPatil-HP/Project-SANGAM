import React from 'react';
import type { Team } from '../types/hackadda';

export const SeatLegend: React.FC = () => (
  <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm border-t border-light-outline-variant font-mono text-mono-sm">
    <span className="text-light-on-surface-variant uppercase">SEAT LEGEND:</span>
    <span className="inline-flex items-center gap-1.5">
      <span className="w-3 h-3 bg-light-on-surface inline-block shrink-0" aria-hidden="true" />
      <span>Filled</span>
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span
        className="w-3 h-3 border-2 border-dashed border-light-primary bg-light-secondary-container/60 inline-block shrink-0"
        aria-hidden="true"
      />
      <span>Open</span>
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span
        className="w-3 h-3 border border-on-warning-container bg-warning-container inline-flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <span className="w-1 h-1 bg-on-warning-container inline-block" />
      </span>
      <span>Pending review</span>
    </span>
  </div>
);

interface SeatMatrixProps {
  team: Team;
  pendingRequestCount?: number;
  compact?: boolean;
}

export const SeatMatrix: React.FC<SeatMatrixProps> = ({
  team,
  pendingRequestCount = 0,
  compact = false,
}) => {
  const filledSeats = team.members.map((m, idx) => ({
    key: `filled-${m.memberId}-${idx}`,
    label: compact ? m.roleLabel.split(' ')[0] : `Filled: ${m.roleLabel}`,
    title: `${m.name} (${m.roleLabel})`,
  }));

  const openSlots: { key: string; label: string; kind: 'open' | 'pending' }[] = [];
  const remaining = Math.max(0, team.targetSize - team.members.length);
  const liveOpenings = team.openings.filter((o) => o.status === 'open');

  let allocatedUsed = 0;
  liveOpenings.forEach((op) => {
    for (let i = 0; i < op.seatsAllocated && allocatedUsed < remaining; i += 1) {
      openSlots.push({
        key: `open-${op.id}-${i}`,
        label: compact ? op.neededSkill.split(' ')[0] : `Open: ${op.neededSkill.split(' ')[0]}`,
        kind: 'open',
      });
      allocatedUsed += 1;
    }
  });

  // Any remaining capacity not yet published as an active opening
  while (openSlots.length < remaining) {
    openSlots.push({
      key: `unpub-${openSlots.length}`,
      label: pendingRequestCount > 0 ? `Pending (${pendingRequestCount})` : 'Open: Unlisted',
      kind: pendingRequestCount > 0 ? 'pending' : 'open',
    });
  }

  // If there are pending requests on an open slot and team has 1+ seats, surface pending indicator cleanly
  const colsClass =
    team.targetSize <= 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4';

  return (
    <div
      className={`grid ${colsClass} gap-2`}
      role="list"
      aria-label={`Seat matrix for ${team.name}`}
    >
      {filledSeats.map((seat) => (
        <div
          key={seat.key}
          role="listitem"
          title={seat.title}
          className="border border-light-on-surface bg-light-surface-container px-2.5 py-2 flex items-center gap-2 min-w-0"
        >
          <span className="w-2.5 h-2.5 bg-light-on-surface shrink-0" aria-hidden="true" />
          <span className="font-mono text-mono-sm text-light-on-surface truncate">
            {seat.label}
          </span>
        </div>
      ))}

      {openSlots.map((slot, idx) => {
        const showPendingChip = idx === 0 && pendingRequestCount > 0 && openSlots.length > 1;
        if (slot.kind === 'pending' || showPendingChip) {
          return (
            <div
              key={slot.key}
              role="listitem"
              className="border border-warning bg-warning-container px-2.5 py-2 flex items-center gap-2 min-w-0"
            >
              <span
                className="w-2.5 h-2.5 border border-on-warning-container inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <span className="w-1 h-1 bg-on-warning-container" />
              </span>
              <span className="font-mono text-mono-sm text-on-warning-container truncate">
                {showPendingChip ? `Pending (${pendingRequestCount})` : slot.label}
              </span>
            </div>
          );
        }
        return (
          <div
            key={slot.key}
            role="listitem"
            className="border-2 border-dashed border-light-primary bg-light-secondary-container/60 px-2.5 py-2 flex items-center gap-2 min-w-0"
          >
            <span
              className="w-2.5 h-2.5 border-2 border-light-primary shrink-0"
              aria-hidden="true"
            />
            <span className="font-mono text-mono-sm text-light-on-secondary-container font-semibold truncate">
              {slot.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};
