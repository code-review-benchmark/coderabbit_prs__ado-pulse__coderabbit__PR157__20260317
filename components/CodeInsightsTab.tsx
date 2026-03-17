"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import type { TimeRange } from "@/lib/dateRange";
import type { AiClassification } from "@/lib/ai/types";
import { SkeletonKPIRow, SkeletonTable } from "./SkeletonLoader";
import { AiKPICards } from "./AiKPICards";
import { AiDeveloperTable } from "./AiDeveloperTable";
import { AiRepoTable } from "./AiRepoTable";
import { AiAdoptionChart } from "./trends/AiAdoptionChart";
import { AiFlaggedCommitsTable } from "./AiFlaggedCommitsTable";
import { AiMethodologyPanel } from "./AiMethodologyPanel";

interface CodeInsightsTabProps {
  adoHeaders: Record<string, string>;
  selectedTeam: string;
  range: TimeRange;
}

export interface RepoBreakdown {
  repoName: string;
  total: number;
  human: number;
  mixed: number;
  aiAssisted: number;
  aiGenerated: number;
  aiPct: number;
}

export interface TeamAiData {
  period: { days: number; from: string; to: string; label: string };
  team: { name: string };
  totalCommitsAnalyzed: number;
  aiAdoptionPct: number;
  distribution: {
    human: number;
    mixed: number;
    aiAssisted: number;
    aiGenerated: number;
  };
  topRepos: RepoBreakdown[];
  lowestRepos: RepoBreakdown[];
}

export interface MemberAiData {
  displayName: string;
  commits: number;
  aiScore: number;
  classification: AiClassification;
}

export interface CommitAiData {
  commitId: string;
  repoName: string;
  author: string;
  message: string;
  date: string;
  score: number;
  classification: AiClassification;
  commitUrl: string;
  signals: string[];
}

interface CodeInsightsState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function CodeInsightsTab({ adoHeaders, selectedTeam, range }: CodeInsightsTabProps) {
  const [team, setTeam] = useState<CodeInsightsState<TeamAiData>>({
    data: null, loading: false, error: null,
  });
  const [members, setMembers] = useState<CodeInsightsState<MemberAiData[]>>({
    data: null, loading: false, error: null,
  });
  const [commits, setCommits] = useState<CodeInsightsState<CommitAiData[]>>({
    data: null, loading: false, error: null,
  });
  const [selectedDeveloper, setSelectedDeveloper] = useState<string | null>(null);

  const fetchIdRef = useRef(0);
  const commitsFetchIdRef = useRef(0);

  // Fetch team + members (does NOT depend on selectedDeveloper)
  const fetchTeamAndMembers = useCallback(async (signal?: AbortSignal) => {
    if (!selectedTeam) return;

    const requestId = ++fetchIdRef.current;
    const fetchOpts = { headers: adoHeaders, cache: "no-store" as RequestCache, signal };
    const params = `team=${encodeURIComponent(selectedTeam)}&range=${encodeURIComponent(range)}`;

    setTeam({ data: null, loading: true, error: null });
    setMembers({ data: null, loading: true, error: null });

    const teamPromise = fetch(`/api/ai-scores/team?${params}`, fetchOpts);
    const membersPromise = fetch(`/api/ai-scores/members?${params}`, fetchOpts);

    // Ensure both promises are always observed to avoid unhandled rejections
    membersPromise.catch(() => {});

    try {
      const res = await teamPromise;
      if (fetchIdRef.current !== requestId) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `API error: ${res.status}`);
      }
      const json = await res.json();
      if (fetchIdRef.current !== requestId || signal?.aborted) return;
      setTeam({ data: json, loading: false, error: null });
    } catch (err) {
      if (signal?.aborted) return;
      if (fetchIdRef.current !== requestId) return;
      setTeam({ data: null, loading: false, error: err instanceof Error ? err.message : "Failed to load team summary" });
    }

    try {
      const res = await membersPromise;
      if (fetchIdRef.current !== requestId) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `API error: ${res.status}`);
      }
      const json = await res.json();
      if (fetchIdRef.current !== requestId || signal?.aborted) return;
      setMembers({ data: json.members ?? json, loading: false, error: null });
    } catch (err) {
      if (signal?.aborted) return;
      if (fetchIdRef.current !== requestId) return;
      setMembers({ data: null, loading: false, error: err instanceof Error ? err.message : "Failed to load members" });
    }
  }, [selectedTeam, range, adoHeaders]);

  // Fetch commits (depends on selectedDeveloper)
  const fetchCommits = useCallback(async (signal?: AbortSignal) => {
    if (!selectedTeam) return;

    const requestId = ++commitsFetchIdRef.current;
    const fetchOpts = { headers: adoHeaders, cache: "no-store" as RequestCache, signal };
    let params = `team=${encodeURIComponent(selectedTeam)}&range=${encodeURIComponent(range)}`;
    if (selectedDeveloper) {
      params += `&author=${encodeURIComponent(selectedDeveloper)}`;
    }

    setCommits({ data: null, loading: true, error: null });

    try {
      const res = await fetch(`/api/ai-scores/commits?${params}`, fetchOpts);
      if (commitsFetchIdRef.current !== requestId) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `API error: ${res.status}`);
      }
      const json = await res.json();
      if (commitsFetchIdRef.current !== requestId || signal?.aborted) return;
      setCommits({ data: json.commits ?? json, loading: false, error: null });
    } catch (err) {
      if (signal?.aborted) return;
      if (commitsFetchIdRef.current !== requestId) return;
      setCommits({ data: null, loading: false, error: err instanceof Error ? err.message : "Failed to load commits" });
    }
  }, [selectedTeam, range, adoHeaders, selectedDeveloper]);

  // Fetch team+members when team/range changes
  useEffect(() => {
    const controller = new AbortController();
    setSelectedDeveloper(null);
    fetchTeamAndMembers(controller.signal);
    return () => controller.abort();
  }, [fetchTeamAndMembers]);

  // Fetch commits when team/range/selectedDeveloper changes
  useEffect(() => {
    const controller = new AbortController();
    fetchCommits(controller.signal);
    return () => controller.abort();
  }, [fetchCommits]);

  const teamData = team.data;

  // Pre-compute combined repos to avoid null-check issues in JSX
  const allRepos = useMemo(() => {
    if (!teamData) return [];
    const topNames = new Set(teamData.topRepos.map((r) => r.repoName));
    return [...teamData.topRepos, ...teamData.lowestRepos.filter((r) => !topNames.has(r.repoName))];
  }, [teamData]);

  // No team selected
  if (!selectedTeam) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-[15px] font-semibold text-pulse-text mb-1">
          Select a team to view Code Insights
        </h2>
        <p className="text-[13px] text-pulse-muted max-w-[280px]">
          Choose a team from the dropdown above to view AI detection scores and flagged commits.
        </p>
      </div>
    );
  }

  const isLoading = team.loading;
  const primaryError = team.error;

  return (
    <div>
      {/* Loading state */}
      {isLoading && (
        <>
          <SkeletonKPIRow />
          <SkeletonTable rows={5} />
        </>
      )}

      {/* Error state */}
      {primaryError && !isLoading && (
        <div className="bg-pulse-red-bg border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-sm text-pulse-red">{primaryError}</p>
          <button
            onClick={() => fetchTeamAndMembers()}
            className="mt-2 text-[12px] font-medium text-pulse-red hover:underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Data sections */}
      {teamData && !isLoading && (
        <>
          {/* KPI Cards Row */}
          <section data-testid="team-summary-section" className="mb-6">
            <AiKPICards data={teamData} />
          </section>

          {/* Methodology Disclosure Panel */}
          <section className="mb-6" data-testid="methodology-section">
            <AiMethodologyPanel />
          </section>

          {/* AI Adoption Trend Chart */}
          <section className="mb-6" data-testid="ai-trend-section">
            <AiAdoptionChart adoHeaders={adoHeaders} selectedTeam={selectedTeam} />
          </section>

          {/* Two-column layout: Developer + Repo breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6" data-testid="members-section">
            {/* Developer Breakdown (left) */}
            {members.loading && <SkeletonTable rows={5} />}
            {members.error && (
              <div className="bg-pulse-card border border-pulse-border rounded-lg p-4">
                <p className="text-[13px] text-pulse-muted">Failed to load developer data.</p>
              </div>
            )}
            {members.data && (
              <AiDeveloperTable
                members={members.data}
                teamName={teamData.team.name}
                periodLabel={teamData.period.label}
                selectedDeveloper={selectedDeveloper}
                onSelectDeveloper={setSelectedDeveloper}
              />
            )}

            {/* Repo Breakdown (right) */}
            <AiRepoTable repos={allRepos} />
          </div>

          {/* Flagged Commits Table */}
          <section data-testid="commits-section" className="mb-6">
            {commits.loading && <SkeletonTable rows={5} />}
            {commits.error && (
              <div className="bg-pulse-card border border-pulse-border rounded-lg p-4">
                <p className="text-[13px] text-pulse-muted">Failed to load commit data.</p>
              </div>
            )}
            {commits.data && (
              <AiFlaggedCommitsTable
                commits={commits.data}
                selectedAuthor={selectedDeveloper}
                onClearAuthor={() => setSelectedDeveloper(null)}
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
