import { humanize } from "@/core/errors";
import { MAX_UPLOAD_GB } from "@/core/api/limits";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type Video } from "@/core/api";
import { Sheet } from "../components/Sheet";
import { ago } from "../lib/time";

/** Choreography: videos with ½ tempo, mirror and A–B loop, plus formations drawn on a stage. Staff upload and edit. */
/** One long phone recording can eat the storage plan – keep videos short and say the limit before the upload starts. */
const MAX_VIDEO_MB = MAX_UPLOAD_GB * 1024;
export function Choreo({ teamId, staff, onBack, toast, mode = "choreo" }: { teamId: string; staff: boolean; onBack: () => void; toast: (m: string) => void; mode?: "choreo" | "formations" }) {
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Video[]>([]);
  const [open, setOpen] = useState<Video | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => { const v = await api.listVideos(teamId); setVideos(v); setOpen((o) => (o ? v.find((x) => x.id === o.id) ?? null : null)); }, [teamId]);
  useEffect(() => { void load(); }, [load]);
  const shown = mode === "formations" ? videos.filter((v) => v.formations.length > 0 || staff) : videos;
  if (open) return <VideoView video={open} staff={staff} backLabel={mode === "formations" ? t("choreo.formations") : t("team.choreo")} onBack={() => { setOpen(null); void load(); }} onChanged={() => void load()} toast={toast} />;
  return (
    <section className="screen">
      <button className="linklike" onClick={onBack}>‹ {t("team.myTeam")}</button>
      <header className="topbar"><h1 className="display">{mode === "formations" ? t("choreo.formations") : t("team.choreo")}</h1>{staff && mode === "choreo" && <button className="ghost small" onClick={() => setAdding(true)}>+ {t("choreo.upload")}</button>}</header>
      {mode === "formations" && <p className="small muted" style={{ marginTop: 0 }}>{t("choreo.formationsIntro")}</p>}
      <div className="card list">
        {shown.map((v) => <button key={v.id} className="item" onClick={() => setOpen(v)} data-testid="video"><span className="avatar small">▶</span><span className="grow">{v.title}<div className="tiny">{v.uploader_name} · {ago(v.created_at)}{v.formations.length ? ` · ${t("choreo.formationsN", { n: v.formations.length })}` : ""}</div></span><span className="gold">›</span></button>)}
        {!shown.length && <p className="muted">{mode === "formations" ? t("choreo.noFormations") : t("choreo.empty")}</p>}
      </div>
      <p className="tiny">{t("choreo.privacy")}</p>
      {adding && <UploadSheet teamId={teamId} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void load(); }} toast={toast} />}
    </section>
  );
}

function UploadSheet({ teamId, onClose, onDone, toast }: { teamId: string; onClose: () => void; onDone: () => void; toast: (m: string) => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(""); const [file, setFile] = useState<File | null>(null); const [tooBig, setTooBig] = useState(false); const [busy, setBusy] = useState(false); const [notes, setNotes] = useState(""); const [pct, setPct] = useState(0);
  return (
    <Sheet onClose={onClose} eyebrow={t("team.choreo")} title={t("choreo.upload")}>
      <label className="field"><span>{t("choreo.title")}</span><input id="video-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("choreo.titlePh")} /></label>
      <label className="field"><span>{t("choreo.file")}</span><input id="video-file" type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0] ?? null; setTooBig(!!f && f.size > MAX_VIDEO_MB * 1024 * 1024); setFile(f && f.size <= MAX_VIDEO_MB * 1024 * 1024 ? f : null); }} /></label>
      {tooBig ? <p className="error small" role="alert" data-testid="video-toobig">{t("choreo.tooBig", { gb: MAX_UPLOAD_GB })}</p> : <p className="tiny muted" style={{ margin: 0 }}>{t("choreo.maxSize", { gb: MAX_UPLOAD_GB })}</p>}
      <label className="field"><span>{t("choreo.notes")}</span><textarea id="video-notes" rows={3} value={notes} placeholder={t("choreo.notesPh")} onChange={(e) => setNotes(e.target.value)} /></label>
      <p className="tiny">{t("choreo.uploadHint")}</p>
      <button className="cta" disabled={busy || !title.trim() || !file} onClick={async () => { setBusy(true); try { await api.uploadVideo(teamId, title.trim(), file!, notes.trim() || null, (sent, total) => setPct(total ? Math.min(99, Math.round((sent / total) * 100)) : 0)); toast(t("choreo.uploaded")); onDone(); } catch (e) { toast(humanize(String((e as Error).message ?? e))); } finally { setBusy(false); } }}>{busy ? `${t("choreo.uploading")} ${pct} %` : t("choreo.uploadBtn")}</button>
    </Sheet>
  );
}

function VideoView({ video, staff, onBack, onChanged, toast, backLabel }: { video: Video; staff: boolean; onBack: () => void; onChanged: () => void; toast: (m: string) => void; backLabel?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState(1);
  const [mirror, setMirror] = useState(false);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
    const [bpm, setBpm] = useState(120);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [rate]);
  const onTime = () => { const v = ref.current; if (v && a != null && b != null && b > a && (v.currentTime >= b || v.currentTime < a - 0.3)) { v.currentTime = a; if (v.paused) void v.play().catch(() => undefined); } };
  const eight = () => { const v = ref.current; if (!v) return; const s = Math.max(0, v.currentTime); const len = 8 * 60 / bpm; setA(s); setB(Math.min(v.duration || s + len, s + len)); v.currentTime = s; if (v.paused) void v.play().catch(() => undefined); };
  const cur = () => ref.current?.currentTime ?? 0;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  return (
    <section className="screen">
      <button className="linklike" onClick={onBack}>‹ {backLabel ?? t("team.choreo")}</button>
      <header className="topbar"><h1 className="display">{video.title}</h1>{staff && <button className="ghost small danger" onClick={async () => { await api.deleteVideo(video.id); toast(t("feed.deleted")); onBack(); }}>{t("common.delete")}</button>}</header>
      {(video.url ? (
        <>
          <video ref={ref} src={video.url} controls playsInline className={"choreo-video" + (mirror ? " mirror" : "")} onTimeUpdate={onTime} onLoadedMetadata={() => { if (ref.current) ref.current.playbackRate = rate; }} />
          <div className="field"><span>{t("choreo.tempo")}</span><div className="chips">{[0.5, 0.75, 1].map((r) => <button key={r} className={"chip" + (rate === r ? " on" : "")} onClick={() => setRate(r)}>{r === 1 ? t("choreo.fullTempo") : `${r * 100} %`}</button>)}<button className={"chip" + (mirror ? " on" : "")} onClick={() => setMirror(!mirror)}>{t("choreo.mirror")}</button></div></div>
          <div className="field"><span>{t("choreo.loop")}</span><div className="chips">
            <button className={"chip" + (a != null ? " on" : "")} onClick={() => setA(cur())}>A {a != null ? fmt(a) : ""}</button>
            <button className={"chip" + (b != null ? " on" : "")} onClick={() => setB(cur())}>B {b != null ? fmt(b) : ""}</button>
            <button className="chip" onClick={eight}>{t("choreo.eightCount")}</button><select className="chip" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="BPM">{[90, 100, 110, 120, 128, 130, 140, 150].map((x) => <option key={x} value={x}>{x} BPM</option>)}</select>
            {(a != null || b != null) && <button className="chip" onClick={() => { setA(null); setB(null); }}>{t("choreo.clearLoop")}</button>}
          </div><p className="tiny">{t("choreo.loopHint")}</p></div>
        </>
      ) : <p className="muted">{t("choreo.noFile")}</p>)}
      <VideoNotes video={video} staff={staff} onChanged={onChanged} toast={toast} />
    </section>
  );
}

/** Notes on this video – counts, cues, what to practise. Trainers write; dancers and parents read. */
function VideoNotes({ video, staff, onChanged, toast }: { video: Video; staff: boolean; onChanged: () => void; toast: (m: string) => void }) {
  const { t } = useTranslation();
  const [edit, setEdit] = useState(false); const [text, setText] = useState(video.notes ?? "");
  useEffect(() => { setText(video.notes ?? ""); }, [video.id, video.notes]);
  const save = async () => { await api.updateVideo(video.id, { notes: text.trim() || null }); setEdit(false); toast(t("common.saved")); onChanged(); };
  if (!staff && !video.notes) return null;
  return (
    <div className="card" data-testid="video-notes"><div className="row between"><div className="eyebrow">{t("choreo.notes")}</div>{staff && !edit && <button className="linklike small" onClick={() => setEdit(true)}>{video.notes ? t("common.edit") : t("choreo.addNotes")}</button>}</div>
      {edit ? (<><textarea rows={4} value={text} placeholder={t("choreo.notesPh")} onChange={(e) => setText(e.target.value)} data-testid="video-notes-input" /><div className="row" style={{ gap: 8 }}><button className="cta small" onClick={() => void save()}>{t("common.save")}</button><button className="ghost small" onClick={() => { setEdit(false); setText(video.notes ?? ""); }}>{t("common.cancel")}</button></div></>)
        : <p className="small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{video.notes}</p>}
    </div>
  );
}
