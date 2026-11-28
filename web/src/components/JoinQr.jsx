// QR card on the presenter's Group buy screen: other shops scan it and join from their phones.
import { useEffect, useState } from 'react';

const PUBLIC_ORIGIN = String(
  import.meta.env.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : ''),
).replace(/\/+$/, '');

export const joinLink = (poolId) => `${PUBLIC_ORIGIN}/?join=${encodeURIComponent(poolId)}`;

function isLocalLink(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}

export default function JoinQr({ poolId, className = '' }) {
  const link = joinLink(poolId);
  const [svg, setSvg] = useState(null);

  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then((mod) => {
        const QRCode = mod.default ?? mod;
        return QRCode.toString(link, {
          type: 'svg',
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' },
        });
      })
      .then((text) => {
        if (alive) setSvg(text);
      })
      .catch((err) => console.warn('[mise] QR code failed', err));
    return () => {
      alive = false;
    };
  }, [link]);

  return (
    <div className={`t-card rounded-tile p-4 ${className}`}>
      <div className="flex items-center gap-4">
        {svg ? (
          <div
            role="img"
            aria-label="QR code to join the group buy"
            className="h-[184px] w-[184px] flex-none bg-white [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <div className="h-[184px] w-[184px] flex-none rounded-lg bg-soft" aria-hidden="true" />
        )}
        <p className="text-[21px] font-semibold leading-snug tracking-tight">
          Got a shop nearby?
          <br />
          Scan to join
        </p>
      </div>
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        className="mt-2.5 block break-all text-[13px] leading-snug text-muted underline-offset-2 hover:underline"
      >
        {link.replace(/^https?:\/\//, '')}
      </a>
      {isLocalLink(link) && (
        <p className="mt-1 text-[13px] leading-snug text-muted">Open Mise from the public link so phones can reach it</p>
      )}
    </div>
  );
}
