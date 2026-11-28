import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { CheckIcon, CopyIcon } from './icons.jsx';
import { LoadingBubble, Sheet } from './ui.jsx';

async function copyText(text) {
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

export default function SendSheet({ onClose }) {
  const [draft, setDraft] = useState(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .send()
      .then((res) => {
        if (alive) setDraft(String(res?.whatsapp ?? ''));
      })
      .catch((err) => {
        console.warn(err);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  const onCopy = async () => {
    if (draft && (await copyText(draft))) setCopied(true);
  };

  return (
    <Sheet onClose={onClose} label="Order message">
      <h2 className="text-[24px] font-semibold tracking-tight">Your order message</h2>
      <p className="mt-1 text-[16px] text-muted">Copy it into WhatsApp.</p>

      <div className="mt-4 rounded-tile bg-soft p-3">
        {draft === null && !failed && <LoadingBubble text="Writing it up" />}
        {failed && <p className="p-2 text-[16px] text-danger">Couldn't get the message. Try again.</p>}
        {draft !== null && (
          <div className="ml-auto max-w-[92%] whitespace-pre-wrap break-words rounded-bubble rounded-br-md bg-paid-soft px-4 py-3 text-[16px] leading-relaxed">
            {draft}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onCopy}
        disabled={!draft}
        className="btn btn-dark mt-4 h-14 w-full text-[18px]"
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? 'Copied' : 'Copy'}
      </button>

      <p className="mt-4 text-center text-[16px] font-medium">Nothing is sent until you press send in WhatsApp.</p>

      <button type="button" onClick={onClose} className="mt-3 h-12 w-full rounded-full text-[16px] text-muted hover:bg-soft">
        Close
      </button>
    </Sheet>
  );
}
