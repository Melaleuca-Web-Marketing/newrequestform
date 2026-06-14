import { slotsForPage, type GrowPageKey } from "@/lib/grow/slotTemplate";

export interface GrowPreviewBanner {
  slotKey: string;
  size: string | null;
  ctaLabel: string | null;
  linkDirection: string | null;
  imageInfo: string | null;
  content: Record<string, string>;
}

function escapeHtml(value: string) {
  return (value || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!)
  );
}

/** Build a self-contained replica of a GROW page for the given locale. */
export function buildGrowPreviewHtml({
  page,
  locale,
  banners,
}: {
  page: GrowPageKey;
  locale: string;
  banners: GrowPreviewBanner[];
}): string {
  const bySlot = new Map(banners.map((b) => [b.slotKey, b]));
  const slots = slotsForPage(page);

  const cards = slots
    .map((slot) => {
      const b = bySlot.get(slot.slotKey);
      const text = (b?.content?.[locale] ?? "").trim();
      const cta = (b?.ctaLabel ?? "").trim();
      const link = (b?.linkDirection ?? "").trim();
      const imageInfo = (b?.imageInfo ?? "").trim();
      const size = (b?.size ?? "").trim();
      const empty = !text && !cta && !imageInfo;

      const imageBlock =
        slot.image
          ? `<div class="img">${imageInfo ? escapeHtml(imageInfo) : "Image"}</div>`
          : "";

      return `
      <section class="card${empty ? " empty" : ""}" data-slot="${slot.slotKey}">
        <div class="card__head">
          <span class="card__label">${escapeHtml(slot.label)}</span>
          ${size ? `<span class="card__size">${escapeHtml(size)}</span>` : ""}
        </div>
        ${imageBlock}
        <div class="card__text">${
          text ? escapeHtml(text).replace(/\n/g, "<br>") : '<span class="muted">— no text —</span>'
        }</div>
        ${cta ? `<div class="cta">${escapeHtml(cta)}</div>` : ""}
        ${link ? `<div class="link">→ ${escapeHtml(link)}</div>` : ""}
      </section>`;
    })
    .join("");

  const pageTitle = page === "HOME" ? "GROW Home Page" : "Update Center";

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<style>
  :root { --grow:#2f8f2f; --grow-dark:#1f6b22; --ink:#1f2937; --muted:#6b7280; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: var(--ink); background:#f1f5f1; }
  .topbar { background: linear-gradient(90deg, var(--grow), var(--grow-dark)); color:#fff; padding:10px 16px; font-weight:700; letter-spacing:.5px; display:flex; align-items:center; gap:10px; }
  .topbar .pill { background:#cde640; color:#1f6b22; border-radius:4px; padding:2px 8px; font-size:12px; }
  .page-title { font-size:13px; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); padding:14px 16px 4px; }
  .wrap { padding: 4px 16px 32px; display:flex; flex-direction:column; gap:12px; }
  .card { background:#fff; border:1px solid #e5e7eb; border-radius:10px; padding:12px 14px; box-shadow:0 1px 2px rgba(0,0,0,.04); transition: outline .15s, background-color .15s; }
  .card.empty { background:#fafafa; border-style:dashed; }
  .card__head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
  .card__label { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.06em; color:var(--grow-dark); }
  .card__size { font-size:11px; color:var(--muted); }
  .img { height:90px; border-radius:8px; background:repeating-linear-gradient(45deg,#eef2ee,#eef2ee 10px,#e5ebe5 10px,#e5ebe5 20px); display:flex; align-items:center; justify-content:center; color:var(--muted); font-size:12px; margin-bottom:8px; text-align:center; padding:6px; }
  .card__text { font-size:14px; line-height:1.4; white-space:pre-wrap; }
  .muted { color:#9ca3af; font-style:italic; }
  .cta { display:inline-block; margin-top:10px; background:var(--grow); color:#fff; font-weight:600; font-size:13px; padding:6px 14px; border-radius:6px; }
  .link { margin-top:8px; font-size:12px; color:var(--grow-dark); word-break:break-all; }
  .preview-highlight { outline:2px solid var(--grow) !important; outline-offset:4px; background-color: rgba(47,143,47,.07) !important; }
</style>
</head><body>
  <div class="topbar"><span>Melaleuca</span><span class="pill">GROW</span></div>
  <div class="page-title">${escapeHtml(pageTitle)}</div>
  <div class="wrap">${cards}</div>
  <script>
    window.addEventListener('message', function(e){
      if(!e.data || e.data.type !== 'highlight') return;
      document.querySelectorAll('.preview-highlight').forEach(function(el){ el.classList.remove('preview-highlight'); });
      if(e.data.selector){
        var els = document.querySelectorAll(e.data.selector);
        els.forEach(function(el){ el.classList.add('preview-highlight'); });
        if(els[0]){
          var rect = els[0].getBoundingClientRect();
          var top = rect.top + window.pageYOffset - Math.max(0,(window.innerHeight - rect.height)/2);
          window.scrollTo({ top: Math.max(0, top), behavior:'smooth' });
        }
      }
    });
  </script>
</body></html>`;
}
