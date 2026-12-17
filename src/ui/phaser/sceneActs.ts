// 2.8.0 groundwork: which things on the tile scene stand for which of this turn's actions. Plain data, no Phaser,
// so the App can light the button of what was tapped. A deer only for now.
import type { RunView } from '../../engine';
import type { SceneAct, SceneWay } from './FieldScene';

/** An action on the scene: which action and target it plays, and the words for it. */
export type TileAct = SceneAct & { id: string; target?: string; label: string };

/** The next place on the way to the goal, by the map's paths (the Glen for a deer). */
function nextToGoal(view: RunView): string | undefined {
  const nodes = view.map.nodes;
  const here = nodes.find((n) => n.here);
  const goal = nodes.find((n) => n.goal);
  if (!here || !goal || here.id === goal.id) return undefined;
  const prev = new Map<string, string>([[here.id, '']]);
  const queue = [here.id];
  while (queue.length) {
    const id = queue.shift()!;
    if (id === goal.id) break;
    for (const [a, b] of view.map.paths) {
      const n = a === id ? b : b === id ? a : null;
      if (n && !prev.has(n)) { prev.set(n, id); queue.push(n); }
    }
  }
  if (!prev.has(goal.id)) return undefined;
  let k = goal.id;
  while (prev.get(k) !== here.id) { k = prev.get(k)!; if (!k) return undefined; }
  return k;
}

export function sceneActs(view: RunView): { acts: TileAct[]; ways: SceneWay[] } {
  const acts: TileAct[] = [];
  const nodes = view.map.nodes;
  const here = nodes.find((n) => n.here);
  const find = (id: string) => view.actions.find((a) => a.id === id);
  const owned = new Set<string>();
  // the hunter's turn: hide by cover, bolt with the herd, fight the hunters, call out, or eat on
  const on: [string, SceneAct['on']][] = [['hide', 'cover'], ['bolt', 'herd'], ['fight', 'foe'], ['warn', 'self'], ['risky', 'food']];
  for (const [id, where] of on) {
    const a = find(id);
    if (a) acts.push({ key: id, id, on: where, label: a.label, disabled: !!a.disabled });
  }
  const rest = find('rest');
  if (rest) acts.push({ key: 'rest', id: 'rest', on: 'self', direct: true, label: rest.label, disabled: !!rest.disabled });
  // the herd: follow it (or lead it) on toward the Glen, out by the way that leads there
  const goalStep = nextToGoal(view);
  for (const id of ['follow', 'lead']) {
    const a = find(id);
    if (!a) continue;
    if (a.targets?.length) {
      // danger on the next step: tapping the herd takes the safe way round, and each way out does its own
      const safe = a.targets[1] ?? a.targets[0];
      for (const t of a.targets) {
        acts.push({ key: `${id}:${t.id}`, id, target: t.id, on: t === safe ? 'herd' : 'exit', place: t.id, label: t.label, disabled: !!a.disabled });
        owned.add(t.id);
      }
    } else if (goalStep) {
      acts.push({ key: id, id, on: 'herd', place: goalStep, label: a.label, disabled: !!a.disabled });
      owned.add(goalStep);
    }
  }
  const settle = find('settle');
  if (settle) acts.push({ key: 'settle', id: 'settle', on: 'herd', label: settle.label, disabled: !!settle.disabled });
  const travel = find('travel');
  for (const t of travel?.targets ?? []) {
    if (owned.has(t.id)) continue;
    acts.push({ key: `travel:${t.id}`, id: 'travel', target: t.id, on: 'exit', place: t.id, label: `Travel to ${t.label}`, disabled: !!travel!.disabled });
  }
  // every place next door has its way out, even when you cannot take it this turn
  const ways: SceneWay[] = [];
  if (here) {
    for (const n of view.neighbours) {
      const node = nodes.find((x) => x.id === n.id);
      if (!node) continue;
      const tone = n.danger === 'dangerous' || n.danger === 'wary' ? 'danger' : n.id === goalStep ? 'goal' : 'plain';
      ways.push({ id: n.id, dx: node.x - here.x, dy: node.y - here.y, tone });
    }
  }
  return { acts, ways };
}
