// 2.4.0, dev and test copies only: what the Test sheet on the play screen has asked for. A hunt or a move to play now
// on the scene, and a weather to show in place of the real one. Nothing here changes the game: the life, its odds and
// its saves stay as they are. The live build never shows the Test button, so this stays empty there.
import { useSyncExternalStore } from 'react';
import type { Outcome } from './pixel/piece';
import type { WeatherLook } from './pixel/weather';
import type { SeasonName } from './sound/places';

export interface TestScene {
  /** a hunter's set piece (hawk, wolf, fox ...), or your own Hide or Bolt */
  pred?: string;
  move?: 'hide' | 'bolt';
  outcome: Outcome;
  /** the hunter takes one of your herd or young instead of you */
  mate: boolean;
  /** counts up on every tap, so the same hunt plays again */
  n: number;
  /** the turn it was asked for on; the next turn goes back to the game's own set pieces */
  turn: number;
}
export interface TestTools {
  scene: TestScene | null;
  weather: WeatherLook | null;
  /** 2.4.2: hear another place's or season's background sound, in place of where you are and when */
  place: string | null;
  season: SeasonName | null;
}

let state: TestTools = { scene: null, weather: null, place: null, season: null };
let count = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function playTestScene(s: Omit<TestScene, 'n'>): void { state = { ...state, scene: { ...s, n: ++count } }; emit(); }
export function setTestWeather(w: WeatherLook | null): void { state = { ...state, weather: w }; emit(); }
export function setTestPlace(p: string | null): void { state = { ...state, place: p }; emit(); }
export function setTestSeason(s: SeasonName | null): void { state = { ...state, season: s }; emit(); }
export function getTestTools(): TestTools { return state; }
export function useTestTools(): TestTools {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state, () => state);
}
