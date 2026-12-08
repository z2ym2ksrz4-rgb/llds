import type { Appearance, PayCode, PayKind } from "@/core/api";
import appConfig from "../../../../app.config.json";

export const PAY_KINDS: PayKind[] = ["shop", "punch", "event", "season"];

/** Until the school's real MobilePay boxes are entered: two placeholders on the standard number, so every flow works. */
export const DUMMY_CODES: PayCode[] = [
  { id: "moms", label: "Med moms (fx webshop)", number: appConfig.mobilepay.number, dummy: true },
  { id: "udenmoms", label: "Uden moms (fx hold og workshops)", number: appConfig.mobilepay.number, dummy: true },
];
export const DUMMY_USE: Record<PayKind, string> = { shop: "moms", punch: "udenmoms", event: "udenmoms", season: "udenmoms" };

export const payCodes = (a: Appearance): PayCode[] => (a.pay?.codes?.length ? a.pay.codes : DUMMY_CODES);
export const payUse = (a: Appearance): Record<PayKind, string> => ({ ...DUMMY_USE, ...(a.pay?.codes?.length ? a.pay.use ?? {} : {}) });

/** The MobilePay box a payment of this kind goes to. Falls back to the first code, then to the standard number. */
export function payCodeFor(a: Appearance, kind: PayKind): PayCode {
  const codes = payCodes(a);
  return codes.find((c) => c.id === payUse(a)[kind]) ?? codes[0] ?? { id: "std", label: appConfig.mobilepay.name, number: appConfig.mobilepay.number };
}

/** Reads the link inside an uploaded QR picture (so "Åbn MobilePay" also works on the phone). null when it cannot be read. */
export async function readQr(file: File): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const ctx = cv.getContext("2d"); if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const { default: jsQR } = await import("jsqr");
    return jsQR(img.data, img.width, img.height)?.data || null;
  } catch { return null; }
}
