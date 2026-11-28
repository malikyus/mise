// Share links for drafts. Nothing is ever sent from Mise: each link opens a prefilled
// draft in the owner's own app (WhatsApp, Telegram, email), and they press send there.

export const PUBLIC_ORIGIN = String(
  import.meta.env.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : ''),
).replace(/\/+$/, '');

const enc = encodeURIComponent;

export const whatsappLink = (text) => `https://wa.me/?text=${enc(text)}`;

export const telegramLink = (url, text) => `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`;

export const mailtoLink = (subject, body) => `mailto:?subject=${enc(subject)}&body=${enc(body)}`;

// The order draft is one block per supplier ("Hi <supplier>, it's <shop> (<area>). ..."),
// separated by blank lines, then an optional group buy line. Returns [{ supplier, shop, body }].
export function supplierBlocks(draft) {
  const out = [];
  for (const block of String(draft || '').split(/\n\s*\n/)) {
    const m = block.trim().match(/^Hi (.+?), it's (.+?) \(/);
    if (m) out.push({ supplier: m[1], shop: m[2], body: block.trim() });
  }
  return out;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without clipboard access (e.g. plain http on a LAN IP).
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}
