// 2.2.0: signature balance. For each species, play the same seeds on a second-life account (signature open)
// with no mutation, with Zigzag, and with the species' signature, at Tier I and at Tier II. Target: the
// signature adds 3 to 8 win-rate points over Zigzag. Run: npx tsx scripts/sigsim.ts 400 (POLICY=smart for the smart bot).
import { act, createAccount, finishRun, rollBirth, startRun, SIGNATURE_OF, tier2UsesOf } from '../src/engine';
import type { Account, SpeciesId, Stat, TraitId } from '../src/engine';
import { pickForTrace as pick } from './policy';

const PREFS: Record<SpeciesId, Stat[]> = {
  mouse: ['senses', 'health', 'mobility'], deer: ['senses', 'health', 'stamina'], wolf: ['strength', 'health', 'stamina'],
  hare: ['mobility', 'senses', 'health'], moose: ['strength', 'stamina', 'health'], tiger: ['strength', 'senses', 'health'],
  mayfly: ['mobility', 'stamina', 'senses'], dormouse: ['senses', 'health', 'stamina'], hawk: ['senses', 'mobility', 'health'],
};

function account(sp: SpeciesId, tier2: boolean): Account {
  const a = createAccount();
  a.unlocked[sp] = true;
  a.livesAs[sp] = 1;
  a.gp[sp] = 3;
  if (tier2) for (const t of Object.keys(a.traitUses) as TraitId[]) a.traitUses[t] = tier2UsesOf(t);
  return a;
}

function life(acc: Account, sp: SpeciesId, seed: number, traits: TraitId[]) {
  const invest: Partial<Record<Stat, number>> = {};
  const prefs = PREFS[sp];
  for (let i = 0; i < acc.gp[sp]; i++) invest[prefs[i % prefs.length]] = (invest[prefs[i % prefs.length]] ?? 0) + 1;
  const started = startRun(acc, sp, invest, traits, rollBirth(sp, seed), seed * 7 + 1);
  let run = started.run;
  let guard = 0;
  while (!run.ended && guard++ < 200) {
    const a = pick(run);
    const next = act(run, a.id, a.target);
    run = next === run || (next.turnsTaken === run.turnsTaken && !next.ended) ? act(run, 'rest') : next;
  }
  const fin = finishRun(started.account, run);
  if (process.env.DIAG) {
    const sg = SIGNATURE_OF[sp];
    diag.uses += fin.account.traitUses[sg] - acc.traitUses[sg];
    diag.turns += run.age;
    const k = fin.report.end.type === 'death' ? (fin.report.end.killedBy ?? fin.report.end.cause.slice(0, 40)) : fin.report.end.type;
    diag.ends[k] = (diag.ends[k] ?? 0) + 1;
  }
  return fin.report.end.type;
}
const diag = { uses: 0, turns: 0, ends: {} as Record<string, number> };

const N = Number(process.argv[2] ?? 400);
const ALL: SpeciesId[] = ['mouse', 'deer', 'wolf', 'hare', 'moose', 'tiger', 'mayfly', 'dormouse', 'hawk'];
const only = process.env.ONLY?.split(',');
console.log(`signature balance, ${N} lives each, bot: ${process.env.POLICY === 'smart' ? 'smart' : 'staple'}`);
console.log('species   tier  none  zigzag  signature  sig-zig');
for (const sp of ALL.filter((s) => !only || only.includes(s))) {
  for (const tier2 of [false, true]) {
    const rate = (traits: TraitId[]) => {
      let w = 0;
      for (let i = 0; i < N; i++) if (life(account(sp, tier2), sp, 5000 + i, traits) === 'win') w++;
      return (w / N) * 100;
    };
    if (process.env.DIAG) {
      for (const tr of [[], [SIGNATURE_OF[sp]]] as TraitId[][]) {
        diag.uses = 0; diag.turns = 0; diag.ends = {};
        rate(tr);
        console.log(`  ${sp} ${tr[0] ?? 'none'}: uses/life ${(diag.uses / N).toFixed(2)}, turns ${(diag.turns / N).toFixed(1)}, ends ${JSON.stringify(diag.ends)}`);
      }
      continue;
    }
    const none = process.env.SKIPNONE ? NaN : rate([]);
    const zig = rate(['zigzag']);
    const sig = rate([SIGNATURE_OF[sp]]);
    const d = sig - zig;
    console.log(`${sp.padEnd(9)} ${tier2 ? 'II' : 'I '}   ${none.toFixed(0).padStart(4)}  ${zig.toFixed(0).padStart(6)}  ${sig.toFixed(0).padStart(9)}  ${(d >= 0 ? '+' : '') + d.toFixed(1)}`);
  }
}
