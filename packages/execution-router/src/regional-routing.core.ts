/**
 * Regional execution routing stub — scores / prefers a region without live cloud.
 * FIXTURE_TESTED only; does not provision or call cloud APIs.
 */

export type RegionId =
  | "eu-central-1"
  | "me-south-1"
  | "me-central-1"
  | "test-lab"
  | "unknown";

export type RegionCandidate = {
  regionId: RegionId;
  /** 0–1 preference from policy / latency stub; null = unknown evidence. */
  affinityScore: number | null;
  residencyApproved: boolean;
  latencyHintMs: number | null;
  /** Live cloud capacity probe — always false in this stub. */
  liveCloudReachable: false;
};

export type RegionPreferenceResult = {
  preferred: RegionId | null;
  ranked: Array<{ regionId: RegionId; score: number | null }>;
  rejected: Array<{ regionId: RegionId; reason: string }>;
  notes: string[];
  evidenceLabel: "FIXTURE_TESTED";
  liveCloud: false;
};

/**
 * Prefer an approved region by affinity; unknown affinity is penalized.
 * Never selects a region that is not residency-approved.
 */
export function preferRegion(candidates: readonly RegionCandidate[]): RegionPreferenceResult {
  const rejected: RegionPreferenceResult["rejected"] = [];
  const eligible: RegionCandidate[] = [];

  for (const c of candidates) {
    if (!c.residencyApproved) {
      rejected.push({ regionId: c.regionId, reason: "RESIDENCY_NOT_APPROVED" });
      continue;
    }
    if (c.liveCloudReachable) {
      // Defensive: stub type forbids true, but never route on live claims.
      rejected.push({ regionId: c.regionId, reason: "LIVE_CLOUD_FORBIDDEN_IN_STUB" });
      continue;
    }
    eligible.push(c);
  }

  const ranked = eligible
    .map((c) => {
      const affinity = c.affinityScore == null ? 0 : c.affinityScore;
      const latencyPenalty =
        c.latencyHintMs == null ? 0.15 : Math.min(0.3, (c.latencyHintMs || 0) / 1000);
      const unknownPenalty = c.affinityScore == null || c.latencyHintMs == null ? 0.5 : 1;
      const score = (affinity * (1 - latencyPenalty)) * unknownPenalty;
      return { regionId: c.regionId, score: Number.isFinite(score) ? score : null };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  const notes: string[] = [];
  if (ranked.length === 0) notes.push("NO_ELIGIBLE_REGION");
  if (ranked[0]?.score != null && ranked[0].score < 0.25) notes.push("LOW_CONFIDENCE_PREFERENCE");
  notes.push("NO_LIVE_CLOUD_ROUTING");

  return {
    preferred: ranked[0]?.regionId ?? null,
    ranked,
    rejected,
    notes,
    evidenceLabel: "FIXTURE_TESTED",
    liveCloud: false,
  };
}
