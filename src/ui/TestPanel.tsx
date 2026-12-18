// 2.4.0, dev and test copies only: the Test sheet on the play screen (the 🧪 button on the top bar). It plays any hunt
// or move on the scene right away, shows any weather, and plays any of the new sounds, so a phone can check them all
// without waiting for them in a life and without typing anything in the address. Nothing in the life changes.
import { useState } from 'react';
import { playSfx } from './sound/audio';
import type { SfxId } from './sound/recipes';
import type { Outcome } from './pixel/piece';
import type { WeatherLook } from './pixel/weather';
import { hitBuzz } from './native';
import { playTestScene, setTestPlace, setTestSeason, setTestWeather, useTestTools } from './testTools';
import { LOC_IDS, LOCATIONS } from '../engine';
import { SEASONS, type SeasonName } from './sound/places';

const HUNTS: [string, string][] = [
  ['hawk', 'Hawk dive'], ['wolf', 'Wolf ambush'], ['fox', 'Fox'], ['rival', 'Rival wolf'], ['rival_tiger', 'Rival tiger'],
  ['rival_hawk', 'Rival hawk'], ['swallow', 'Swallows'], ['trout', 'Trout'], ['crows', 'Crows'], ['dholes', 'Wild dogs'],
];
const OUTCOMES: [Outcome, string][] = [['safe', 'You get away'], ['hurt', 'You are hurt'], ['killed', 'You are taken']];
const WEATHERS: [WeatherLook | null, string][] = [
  [null, 'Real weather'], ['storm', 'Thunderstorm'], ['rain', 'Rain'], ['drizzle', 'Drizzle'], ['mist', 'Mist'],
  ['cold', 'Cold snap'], ['snow', 'Snow'], ['warm', 'Warm light'], ['thermal', 'Rising air'],
];
const SEASON_LABEL: Record<SeasonName, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
/** The 2.4.0 sounds, grouped as the plan has them, each with a plain name. */
const SOUNDS: [string, [SfxId, string][]][] = [
  ['Distress cries (a herd-mate or young lost)', [['loss_bleat', 'Deer, moose'], ['loss_squeal', 'Mouse, dormouse, hare'], ['loss_yelp', 'Wolf, tiger'], ['loss_cheep', 'Hawk']]],
  ['Young', [['young_bleat', 'Fawn, calf'], ['young_squeak', 'Mouse, hare young'], ['young_mew', 'Pup, cub'], ['young_cheep', 'Chick']]],
  ['Footsteps', [['step_meadow', 'Meadow'], ['step_forest', 'Forest'], ['step_river', 'River'], ['step_highland', 'Highland'], ['step_snow', 'Snow']]],
  ['Travel', [['move_herd', 'Herd'], ['move_pack', 'Pack'], ['move_heavy', 'Moose, tiger'], ['move_hare', 'Hare'], ['move_wings', 'Wings'], ['move_soar', 'Soar'], ['move_flutter', 'Flutter'], ['swim', 'Swim']]],
  ['Bolt and Hide', [['bolt_herd', 'Herd bolts'], ['bolt_scrabble', 'Small bolt'], ['bolt_wings', 'Wings bolt'], ['hide_rustle', 'Hide in grass'], ['hide_big', 'Big animal hides']]],
  ['Fights', [['fight_hooves', 'Hooves'], ['fight_snarl', 'Snarl'], ['fight_talons', 'Talons'], ['rut_antlers', 'Antlers'], ['box_thumps', 'Hares box']]],
  ['Your hunts', [['hunt_pack', 'Pack'], ['hunt_sprint', 'Sprint'], ['hunt_pounce', 'Pounce'], ['hunt_stalk', 'Stalk'], ['hunt_swipe', 'Swipe'], ['stoop_whistle', 'Stoop'], ['dive_whistle', 'Dive'], ['strike', 'Strike'], ['flaps', 'Flaps'], ['catch_chord', 'Catch']]],
  ['Hunters', [['approach_hawk', 'Hawk circling'], ['paws_fast', 'Running paws'], ['snarl', 'Snarl'], ['snarl_lunge', 'Lunge'], ['growl', 'Growl'], ['rustle', 'Rustle'], ['splash', 'Splash'], ['crow_caws', 'Crows'], ['scatter', 'Herd scatters'], ['distant_hunt', 'Distant hunt']]],
  ['Doing things', [['act_dig', 'Dig'], ['act_snowdig', 'Dig in snow'], ['act_wade', 'Wade'], ['act_snuffle', 'Snuffle'], ['lapping', 'Drink'], ['sniff', 'Sniff'], ['mark_scratch', 'Mark'], ['egg_drops', 'Lay eggs']]],
  ['Calls', [['howl_chorus', 'Howl chorus'], ['vie_bark', 'Wolf bark'], ['whine', 'Wolf whine'], ['chuff', 'Tiger chuff'], ['skydance', 'Hawk sky dance'], ['warn_deer', 'Deer alarm'], ['swarm_hum', 'Mayfly swarm']]],
  ['Rest', [['nap_breath', 'Nap'], ['hibernate', 'Hibernate'], ['wake_stretch', 'Wake up']]],
  ['Weather', [['thunder_crack', 'Thunder, close'], ['thunder_rumble', 'Thunder, far'], ['rain_hiss', 'Rain'], ['drips', 'Drips'], ['mist_hush', 'Mist'], ['coldsnap', 'Cold snap'], ['warm_hum', 'Warm hum'], ['insects', 'Insects'], ['thermal', 'Rising air']]],
  ['Finds', [['seed_patter', 'Seeds'], ['nut_knock', 'Nuts'], ['bees', 'Bees'], ['vole_squeaks', 'Voles']]],
];

export function TestPanel(p: { turn: number; onPlayed: () => void }) {
  const tools = useTestTools();
  const [outcome, setOutcome] = useState<Outcome>('hurt');
  const [mate, setMate] = useState(false);
  const play = (s: { pred?: string; move?: 'hide' | 'bolt' }) => {
    playTestScene({ ...s, outcome, mate: s.move ? false : mate, turn: p.turn });
    // the phone buzzes as it does when a real attack lands on you (Vibration in Settings)
    if (s.pred && !mate && outcome !== 'safe') hitBuzz();
    p.onPlayed();
  };
  return (
    <div className="testpanel">
      <p className="testnote">Only on the test copy. Pick a hunt or a weather and it shows on the scene now, with its sounds. Nothing in this life changes.</p>
      <h3>How the attack ends</h3>
      <div className="testrow" role="radiogroup" aria-label="How the attack ends">
        {OUTCOMES.map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={outcome === id} className={`testbtn ${outcome === id ? 'on' : ''}`} onClick={() => setOutcome(id)}>{label}</button>
        ))}
        <button type="button" role="checkbox" aria-checked={mate} className={`testbtn ${mate ? 'on' : ''}`} onClick={() => setMate(!mate)}>A herd-mate is taken</button>
      </div>
      <h3>Hunters</h3>
      <div className="testrow">
        {HUNTS.map(([id, label]) => <button key={id} type="button" className="testbtn" onClick={() => play({ pred: id })}>{label}</button>)}
      </div>
      <h3>Your moves</h3>
      <div className="testrow">
        <button type="button" className="testbtn" onClick={() => play({ move: 'hide' })}>Hide</button>
        <button type="button" className="testbtn" onClick={() => play({ move: 'bolt' })}>Bolt</button>
      </div>
      <h3>Weather on the scene</h3>
      <div className="testrow" role="radiogroup" aria-label="Weather on the scene">
        {WEATHERS.map(([id, label]) => (
          <button key={label} type="button" role="radio" aria-checked={tools.weather === id} className={`testbtn ${tools.weather === id ? 'on' : ''}`} onClick={() => { setTestWeather(id); p.onPlayed(); }}>{label}</button>
        ))}
      </div>
      <h3>Place sound</h3>
      <p className="testnote">The background you hear while you play. It stays until you pick Where you are again. The weather above goes over it.</p>
      <div className="testrow" role="radiogroup" aria-label="Place sound">
        <button type="button" role="radio" aria-checked={tools.place === null} className={`testbtn ${tools.place === null ? 'on' : ''}`} onClick={() => setTestPlace(null)}>Where you are</button>
        {LOC_IDS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={tools.place === id} className={`testbtn ${tools.place === id ? 'on' : ''}`} onClick={() => setTestPlace(id)}>{LOCATIONS[id].name}</button>
        ))}
      </div>
      <h3>Season sound</h3>
      <div className="testrow" role="radiogroup" aria-label="Season sound">
        <button type="button" role="radio" aria-checked={tools.season === null} className={`testbtn ${tools.season === null ? 'on' : ''}`} onClick={() => setTestSeason(null)}>Real season</button>
        {SEASONS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={tools.season === id} className={`testbtn ${tools.season === id ? 'on' : ''}`} onClick={() => setTestSeason(id)}>{SEASON_LABEL[id]}</button>
        ))}
      </div>
      <h3>New sounds</h3>
      <p className="testnote">Tap one to hear it.</p>
      {SOUNDS.map(([group, list]) => (
        <div key={group} className="testgroup">
          <div className="testgrouphead">{group}</div>
          <div className="testrow">
            {list.map(([id, label]) => <button key={id} type="button" className="testbtn small" onClick={() => playSfx(id)}>{label}</button>)}
          </div>
        </div>
      ))}
    </div>
  );
}
