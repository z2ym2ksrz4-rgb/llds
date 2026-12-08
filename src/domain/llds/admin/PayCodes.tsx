import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type PayCode, type PayKind } from "@/core/api";
import { useAppearance } from "@/core/appearance";
import { humanize } from "@/core/errors";
import { Sheet } from "../components/Sheet";
import { PAY_KINDS, payCodes, payUse, readQr } from "../lib/paycodes";

/** Admin → Betalinger → MobilePay-koder: the school's MobilePay boxes (e.g. with and without VAT) and which one each kind of payment uses. */
export function PayCodes({ onClose, toast }: { onClose: () => void; toast: (m: string) => void }) {
  const { t } = useTranslation();
  const a = useAppearance((s) => s.a); const save = useAppearance((s) => s.save);
  const [codes, setCodes] = useState<PayCode[]>(() => payCodes(a).map((c) => ({ ...c })));
  const [use, setUse] = useState<Record<PayKind, string>>(() => payUse(a));
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null); const target = useRef<string | null>(null);
  const patch = (id: string, p: Partial<PayCode>) => setCodes((l) => l.map((c) => (c.id === id ? { ...c, ...p, dummy: false } : c)));
  const add = () => setCodes((l) => [...l, { id: "c" + Date.now().toString(36), label: "", number: "" }]);
  const remove = (id: string) => setCodes((l) => l.filter((c) => c.id !== id));
  const upload = async (file: File | undefined) => {
    const id = target.current; if (!file || !id) return; setBusy(id); setErr(null);
    try { const link = await readQr(file); const [up] = await api.uploadCatalog([file], "MobilePay"); patch(id, { image: up.url, link }); if (!link) toast(t("paycodes.unreadable")); }
    catch (e) { setErr(humanize(String((e as Error).message ?? e))); } finally { setBusy(null); }
  };
  const bad = codes.find((c) => !c.label.trim() || (!(c.number ?? "").trim() && !c.image));
  const doSave = async () => {
    setBusy("save"); setErr(null);
    try {
      const clean = codes.map((c) => ({ ...c, label: c.label.trim(), number: (c.number ?? "").replace(/\s/g, "") || null }));
      const fixed = Object.fromEntries(PAY_KINDS.map((k) => [k, clean.some((c) => c.id === use[k]) ? use[k] : clean[0]?.id])) as Record<PayKind, string>;
      await save({ ...a, pay: { codes: clean, use: fixed } }); toast(t("paycodes.saved")); onClose();
    } catch (e) { setErr(humanize(String((e as Error).message ?? e))); } finally { setBusy(null); }
  };
  return (
    <Sheet onClose={onClose} eyebrow={t("pay.adminTitle")} title={t("paycodes.title")}>
      <p className="small muted" style={{ margin: 0 }}>{t("paycodes.intro")}</p>
      {codes.some((c) => c.dummy) && <p className="card warnbox small" data-testid="paycodes-dummy">{t("paycodes.dummy")}</p>}
      <div className="list" data-testid="paycodes">
        {codes.map((c) => (
          <div key={c.id} className="card paycode" data-testid="paycode">
            <label className="field"><span>{t("paycodes.label")}</span><input value={c.label} data-testid="paycode-label" placeholder={t("paycodes.labelPh")} onChange={(e) => patch(c.id, { label: e.target.value })} /></label>
            <label className="field"><span>{t("paycodes.number")}</span><input value={c.number ?? ""} inputMode="numeric" data-testid="paycode-number" placeholder="46664" onChange={(e) => patch(c.id, { number: e.target.value })} /></label>
            <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {c.image && <img src={c.image} alt="" className="qrthumb" data-testid="paycode-image" />}
              <button type="button" className="ghost small" data-testid="paycode-upload" disabled={busy === c.id} onClick={() => { target.current = c.id; fileRef.current?.click(); }}>{busy === c.id ? "…" : c.image ? t("paycodes.replaceQr") : t("paycodes.uploadQr")}</button>
              {c.image && <button type="button" className="linklike small" onClick={() => patch(c.id, { image: null, link: null })}>{t("paycodes.removeQr")}</button>}
              {codes.length > 1 && <button type="button" className="linklike small danger" style={{ marginLeft: "auto" }} data-testid="paycode-remove" onClick={() => remove(c.id)}>{t("common.delete")}</button>}
            </div>
            {!(c.number ?? "").trim() && c.image && <p className="tiny muted" style={{ margin: 0 }}>{t("paycodes.noNumber")}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="ghost" data-testid="paycode-add" onClick={add}>+ {t("paycodes.add")}</button>
      <div className="eyebrow" style={{ marginTop: 8 }}>{t("paycodes.useTitle")}</div>
      {PAY_KINDS.map((k) => (
        <label key={k} className="field"><span>{t(`paycodes.kind.${k}`)}</span>
          <select value={use[k]} data-testid={`paycode-use-${k}`} onChange={(e) => setUse({ ...use, [k]: e.target.value })}>{codes.map((c) => <option key={c.id} value={c.id}>{c.label || t("paycodes.unnamed")}{c.number ? ` · ${c.number}` : ""}</option>)}</select></label>
      ))}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      {bad && <p className="tiny muted" style={{ margin: 0 }}>{t("paycodes.needs")}</p>}
      {err && <p className="error small" role="alert">{err}</p>}
      <button className="cta" data-testid="paycodes-save" disabled={!!bad || !!busy || !codes.length} onClick={() => void doSave()}>{t("common.save")}</button>
    </Sheet>
  );
}
