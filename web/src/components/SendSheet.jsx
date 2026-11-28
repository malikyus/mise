import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { PUBLIC_ORIGIN, copyText, mailtoLink, supplierBlocks, telegramLink, whatsappLink } from '../share.js';
import { ChatIcon, CheckIcon, CopyIcon, MailIcon, PlaneIcon } from './icons.jsx';
import { LoadingBubble, Sheet } from './ui.jsx';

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

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const blocks = draft ? supplierBlocks(draft) : [];
  const shopName = blocks[0]?.shop || "Ali's Chicken";
  const subject = `Order from ${shopName}, ${today}`;
  // One email per supplier; if the draft can't be split, one email with the lot.
  const emails = blocks.length
    ? blocks.map((b) => ({ label: `Email ${b.supplier}`, href: mailtoLink(subject, b.body) }))
    : draft
      ? [{ label: 'Email', href: mailtoLink(subject, draft) }]
      : [];
  const linkClass = 'btn btn-soft h-12 min-w-0 px-3 text-[16px]';
  const off = draft ? {} : { 'aria-disabled': true, tabIndex: -1, style: { pointerEvents: 'none', opacity: 0.45 } };

  const onCopy = async () => {
    if (draft && (await copyText(draft))) setCopied(true);
  };

  return (
    <Sheet onClose={onClose} label="Order message">
      <h2 className="text-[24px] font-semibold tracking-tight">Your order message</h2>
      <p className="mt-1 text-[16px] text-muted">Open it in WhatsApp, Telegram or email, or copy it.</p>

      <div className="mt-4 rounded-tile bg-soft p-3">
        {draft === null && !failed && <LoadingBubble text="Writing it up" />}
        {failed && <p className="p-2 text-[16px] text-danger">Couldn't get the message. Try again.</p>}
        {draft !== null && (
          <div className="ml-auto max-w-[92%] whitespace-pre-wrap break-words rounded-bubble rounded-br-md bg-paid-soft px-4 py-3 text-[16px] leading-relaxed">
            {draft}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <a href={draft ? whatsappLink(draft) : undefined} target="_blank" rel="noreferrer" className={linkClass} {...off}>
          <ChatIcon />
          WhatsApp
        </a>
        <a
          href={draft ? telegramLink(PUBLIC_ORIGIN, draft) : undefined}
          target="_blank"
          rel="noreferrer"
          className={linkClass}
          {...off}
        >
          <PlaneIcon />
          Telegram
        </a>
        {emails.map((e, i) => (
          <a
            key={e.href}
            href={e.href}
            target="_blank"
            rel="noreferrer"
            className={`${linkClass} ${emails.length % 2 === 1 && i === emails.length - 1 ? 'col-span-2' : ''}`}
          >
            <MailIcon />
            <span className="truncate">{e.label}</span>
          </a>
        ))}
      </div>

      <button
        type="button"
        onClick={onCopy}
        disabled={!draft}
        className="btn btn-dark mt-3 h-14 w-full text-[18px]"
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? 'Copied' : 'Copy'}
      </button>

      <p className="mt-4 text-center text-[16px] font-medium">Nothing is sent until you press send.</p>

      <button type="button" onClick={onClose} className="mt-3 h-12 w-full rounded-full text-[16px] text-muted hover:bg-soft">
        Close
      </button>
    </Sheet>
  );
}
