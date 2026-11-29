import type { Metadata } from 'next';
import NotFoundDice, { type Destination } from '@/components/NotFoundDice';
import { TOOLS } from '@/data/tools';
import { WEB_GAMES } from '@/data/webGames';
import { LATEST, shortTitle, thumb, watchUrl } from '@/data/youtube';

export const metadata: Metadata = {
  title: 'ทอยได้หน้า 0 – ไม่พบหน้านี้ | STAYGO',
  robots: { index: false, follow: true },
};

// where the die can send you: every tool and web game
const DESTINATIONS: Destination[] = [
  ...TOOLS.map((t) => ({ href: t.href, icon: t.icon, label: t.label })),
  ...WEB_GAMES.map((g) => ({ href: g.href, icon: '🎮', label: g.title })),
];

export default function NotFound() {
  const clip = LATEST ? { href: watchUrl(LATEST.id), img: thumb(LATEST.id), title: shortTitle(LATEST.title) } : null;
  return (
    <main className="nf">
      <NotFoundDice destinations={DESTINATIONS} clip={clip} />
    </main>
  );
}
