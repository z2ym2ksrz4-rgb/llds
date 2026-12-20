import { useTranslation } from "react-i18next";
import { AUDITION_STEPS, type AuditionStage } from "../lib/audition";

/** The four steps of an audition, the same for administrator, trainers and dancers; `kind` only picks the wording. */
export function AuditionSteps({ stage, kind = "staff" }: { stage: AuditionStage; kind?: "staff" | "dancer" }) {
  const { t } = useTranslation();
  const at = AUDITION_STEPS.indexOf(stage as (typeof AUDITION_STEPS)[number]);
  return (
    <ol className="austeps" data-testid="audition-steps" data-stage={stage}>
      {AUDITION_STEPS.map((s, i) => <li key={s} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span className="n">{i < at ? "✓" : i + 1}</span><span className="l">{t(`stage.${kind}.${s}`)}</span></li>)}
    </ol>
  );
}
