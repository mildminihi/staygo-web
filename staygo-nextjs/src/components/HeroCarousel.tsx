'use client';

import { useEffect, useState } from 'react';

export type HeroClip = { id: string; title: string };

const INTERVAL_MS = 5500;

/**
 * Homepage hero: STAYGO clip thumbnails that cross-fade one after another. Each slide links to its
 * clip on YouTube in a new tab. Rotation pauses while the pointer or keyboard focus is on it, and
 * stays off for visitors who prefer reduced motion (the dots still switch slides).
 */
export default function HeroCarousel({ clips }: { clips: HeroClip[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (paused || reduced || clips.length < 2) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % clips.length), INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [index, paused, reduced, clips.length]);

  if (!clips.length) return null;

  return (
    <div
      className="hero-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="คลิปจากช่อง STAYGO"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="hero-carousel-frame">
        {clips.map((clip, i) => {
          const active = i === index;
          return (
            <a
              key={clip.id}
              href={`https://www.youtube.com/watch?v=${clip.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`hero-slide${active ? ' is-active' : ''}`}
              aria-hidden={!active}
              tabIndex={active ? 0 : -1}
              aria-label={`ดูคลิป ${clip.title} บน YouTube (เปิดแท็บใหม่)`}
            >
              <img
                src={`https://i.ytimg.com/vi/${clip.id}/maxresdefault.jpg`}
                alt={`ภาพปกคลิป ${clip.title} จากช่อง STAYGO`}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : undefined}
                onLoad={(e) => {
                  // YouTube serves a 120×90 grey placeholder (not a 404) when there is no maxres cover
                  const img = e.currentTarget;
                  if (img.naturalWidth <= 120 && !img.src.includes('hqdefault')) img.src = img.src.replace('maxresdefault', 'hqdefault');
                }}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.includes('hqdefault')) img.src = img.src.replace('maxresdefault', 'hqdefault');
                }}
              />
              <span className="hero-slide-caption">
                <span className="hero-slide-play" aria-hidden="true">▶</span>
                <span className="hero-slide-title">{clip.title}</span>
              </span>
            </a>
          );
        })}
      </div>

      {clips.length > 1 && (
        <div className="hero-carousel-dots">
          {clips.map((clip, i) => (
            <button
              key={clip.id}
              type="button"
              className={`hero-carousel-dot${i === index ? ' is-active' : ''}`}
              aria-label={`คลิปที่ ${i + 1} จาก ${clips.length}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
