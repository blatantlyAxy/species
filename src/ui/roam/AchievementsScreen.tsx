// The Achievements screen (his sheet, Jan 2 2027): every achievement by animal as he grouped them, earned ones in
// colour with the day they were earned, the rest grey. Opened from the title screen, beside Field notes.
import { useMemo, useState } from 'react';
import type { Pic } from './roamArt';
import { ACH_GROUPS, ACHIEVEMENTS, badgeArt, earnedAt, noteAccountLives, resetAchievements } from './roamAchievements';
import { TEST_OPEN_ALL } from '../stage';

/** A pixel picture as a crisp image, drawn once. */
const urls = new WeakMap<Pic, string>();
function picUrl(p: Pic): string {
  const had = urls.get(p);
  if (had) return had;
  const c = document.createElement('canvas');
  c.width = p.w; c.height = p.h;
  const ctx = c.getContext('2d');
  if (ctx) p.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch === '.') continue; ctx.fillStyle = p.pal[parseInt(ch, 36)]; ctx.fillRect(x, y, 1, 1); } });
  const u = c.toDataURL();
  urls.set(p, u);
  return u;
}
export function PicImg(p: { pic: Pic; px: number; className?: string }) {
  return <img className={`pixpic ${p.className ?? ''}`} src={picUrl(p.pic)} width={p.pic.w * p.px} height={p.pic.h * p.px} alt="" aria-hidden="true" />;
}

const SEX_MARK = { female: ' ♀', male: ' ♂' } as const;
const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export default function AchievementsScreen(p: { onBack: () => void; livesAs?: Partial<Record<string, number>> }) {
  const [tick, setTick] = useState(0);
  // lives the account already counts, from before achievements came, go toward The Veteran
  useState(() => { noteAccountLives(p.livesAs); return 0; });
  const got = useMemo(() => earnedAt(), [tick]);
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  return (
    <div className="roamnotesscreen" data-screen="achievements">
      <div className="roamnotes achsheet" role="dialog" aria-label="Achievements">
        <b className="roamnotestitle">Achievements</b>
        <span className="roamnotescount">{n} of {ACHIEVEMENTS.length} earned</span>
        <div className="roamnoteslist achlist">
          {ACH_GROUPS.map((g) => {
            const list = ACHIEVEMENTS.filter((a) => a.group === g);
            const have = list.filter((a) => got[a.id]).length;
            return (
              <section key={g} className="achgroup" data-group={g}>
                <h3>{g}<span>{have} of {list.length}</span></h3>
                <ul>
                  {list.map((a) => {
                    const on = !!got[a.id];
                    const art = badgeArt(a, on);
                    return (
                      <li key={a.id} className={on ? 'got' : 'locked'} data-ach={a.id}>
                        {art && <PicImg pic={art} px={2} />}
                        <span>
                          <b>{a.title}{a.sex ? SEX_MARK[a.sex] : ''}</b>
                          {/* his note (Jan 2): the General ones keep what to do a secret until earned */}
                          <span className="achhow">{a.group === 'General' && !on ? '???' : a.how}</span>
                          {on && <span className="achwhen">Earned {when(got[a.id])}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        {TEST_OPEN_ALL && <button className="btn testonly" onClick={() => { resetAchievements(); setTick((t) => t + 1); }}>Test copy only: clear achievements</button>}
        <button className="btn primary" onClick={p.onBack}>Back to home</button>
      </div>
    </div>
  );
}
