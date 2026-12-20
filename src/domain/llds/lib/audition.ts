import type { Team } from "@/core/api";

/** The audition is one process: none → signup → review → answers → published (team.audition_stage, kept by the server). */
export type AuditionStage = "none" | "signup" | "review" | "answers" | "published";
export const AUDITION_STEPS: Exclude<AuditionStage, "none">[] = ["signup", "review", "answers", "published"];

export function stageOf(team: Pick<Team, "hidden" | "audition_open" | "admission"> & { audition_stage?: string | null }): AuditionStage {
  if (team.admission !== "audition") return "none";
  const s = team.audition_stage as AuditionStage | undefined | null;
  if (s && s !== "none") return s;
  if (team.audition_open) return "signup";          // also covers a server/mock that has not set the stage
  return team.hidden ? "review" : "none";
}
