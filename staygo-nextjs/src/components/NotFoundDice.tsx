'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export type Destination = { href: string; icon: string; label: string };
type Clip = { href: string; img: string; title: string } | null;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

// pip positions on a 3x3 grid (0..8) for each face; face 0 (the side that doesn't exist) shows a big 0 instead
const PIPS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

function Die({ face, className = '', label }: { face: number; className?: string; label?: string }) {
  return (
    <span className={`nf-die ${className}`} role="img" aria-label={label ?? String(face)}>
      {face === 0 ? (
        <b className="nf-zero" aria-hidden="true">0</b>
      ) : (
        Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[face].includes(i) ? 'on' : ''} />)
      )}
    </span>
  );
}

export default function NotFoundDice({ destinations, clip }: { destinations: Destination[]; clip: Clip }) {
  const [face, setFace] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [dest, setDest] = useState<Destination | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // count the miss in Google Analytics, with the broken path and where the visitor came from
  useEffect(() => {
    const send = () =>
      window.gtag?.('event', 'page_not_found', {
        missing_path: location.pathname + location.search,
        from_page: document.referrer || '(direct)',
      });
    if (window.gtag) send();
    else window.addEventListener('load', send, { once: true });
    return () => window.removeEventListener('load', send);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function roll() {
    if (rolling) return;
    const final = 1 + rnd(6);
    let next = destinations[rnd(destinations.length)];
    if (dest && destinations.length > 1 && next.href === dest.href) next = destinations[(destinations.indexOf(next) + 1) % destinations.length];
    setRolling(true);
    setDest(null);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const steps = reduced ? 1 : 12;
    let step = 0;
    const tick = () => {
      step++;
      if (step >= steps) {
        setFace(final);
        setRolling(false);
        setDest(next);
        (window as unknown as { SFX?: { play: (s: string) => void } }).SFX?.play?.('land');
        window.gtag?.('event', 'not_found_roll', { destination: next.href });
        return;
      }
      setFace(1 + rnd(6));
      timer.current = setTimeout(tick, 50 + step * 12);
    };
    tick();
  }

  return (
    <div className="nf-wrap">
      <button type="button" className="nf-dice" onClick={roll} aria-label="ทอยลูกเต๋า">
        <Die face={4} label="4" />
        <Die face={face} className={`nf-mid${rolling ? ' rolling' : ''}${face === 0 ? ' blank' : ''}`} label={face === 0 ? '0' : String(face)} />
        <Die face={4} label="4" />
      </button>

      <h1 className="nf-title">{face === 0 && !dest ? 'ทอยได้หน้า 0…' : 'หลงทางไม่เป็นไร'}</h1>
      <p className="nf-sub">
        ลูกเต๋าไม่มีหน้า 0 หน้านี้ก็ไม่มีอยู่จริงเหมือนกัน
        <br />
        ลิงก์อาจพิมพ์ผิด หรือหน้านี้ย้ายไปแล้ว
      </p>

      <div className="nf-result" aria-live="polite">
        {dest ? (
          <>
            <span className="nf-result-label">{`ทอยได้ ${face}! ลองไปที่`}</span>
            {/* tools and games are plain HTML pages in public/, so a normal link, not next/link */}
            <a href={dest.href} className="nf-go">
              <span className="nf-go-icon">{dest.icon}</span>
              <span>{dest.label}</span>
              <span aria-hidden="true">→</span>
            </a>
          </>
        ) : (
          <span className="nf-result-label">{rolling ? 'กำลังทอย…' : 'ทอยลูกเต๋า ให้ดวงพาไปเล่นอะไรสักอย่าง'}</span>
        )}
      </div>

      <div className="nf-actions">
        <button type="button" className="nf-btn yellow" onClick={roll} disabled={rolling}>
          🎲 {dest ? 'ทอยใหม่' : 'ทอยหาทางไปต่อ'}
        </button>
        <Link href="/" className="nf-btn">🏠 กลับหน้าแรก</Link>
        <Link href="/tools/" className="nf-btn">🔧 เครื่องมือทั้งหมด</Link>
      </div>

      {clip && (
        <a className="nf-clip" href={clip.href} target="_blank" rel="noopener noreferrer"
          onClick={() => window.gtag?.('event', 'not_found_clip')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={clip.img} alt="" loading="lazy" />
          <span>
            <small>ระหว่างหลงทาง ดูคลิปล่าสุดของ STAYGO</small>
            <b>{clip.title}</b>
          </span>
        </a>
      )}
    </div>
  );
}
