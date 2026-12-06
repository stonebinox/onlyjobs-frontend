import { DEFAULT_MIN_SCORE } from "@/config/matching";
import { JobResult } from "@/types/JobResult";

// Returns the minScore value unchanged, using DEFAULT_MIN_SCORE as the default when undefined.
// ?? is deliberate — a stored value of 0 must reach the API as 0, not the default.
export const resolveMinScore = (minScore: number | undefined): number =>
  minScore ?? DEFAULT_MIN_SCORE;

// Removes entries with a missing job, already-clicked, skipped, or answered (applied true/false),
// then sorts by score.
// The caller applies the display cap (slice) after this — filtering must always precede capping.
export const filterMatches = (entries: JobResult[]): JobResult[] =>
  entries
    .filter((e) => e.job !== null && !e.clicked && !e.skipped && (e.applied === null || e.applied === undefined))
    .sort((a, b) => b.matchScore - a.matchScore);
