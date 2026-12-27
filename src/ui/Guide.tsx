import { ScreenHead } from './Kit';
import { useState } from 'react';
import type { HiddenId } from '../engine/types';
import { PHASER_MAP } from './phaser/flag';

// How to play: the short in-game version of GLOSSARY.md. Keep the two in step when a term changes.

const BASE_SECTIONS: { id: string; title: string; items: [string, string][] }[] = [
  { id: 'loop', title: 'The loop', items: [
    ['One life at a time', 'You live as one animal from birth until it wins, dies, or grows old. Most lives are 24 to 36 turns.'],
    ['Dying is progress', 'Every life pays out: account XP, Gene Points for that species, mastery, and codex knowledge. The next life starts with more options.'],
    ['Goals', 'Each species wins differently.\n\nMouse: raise two litters under cover. Deer: rise to lead the herd, then bring at least 6 of them to the Sheltered Glen in winter. Wolf: leave your family, find a mate and raise pups to their first hunt.\n\nThe others are under Species.'],
    ['Your legacy', 'The screen after a life ends. It shows what you earned and what changed.'],
  ] },
  { id: 'turn', title: 'A turn', items: [
    ['Turn', 'Pick one action. The world then moves on: time passes, something may happen, and the next turn begins.'],
    ['The Play screen', 'Everything for a turn fits on one screen: where you are, your goal, the scene and your choices.\n\nPick an action each turn. Open details only when you need them.'],
    ['Goal counter', 'Your progress toward the goal sits in the top bar.\n\nOpen it to see each step and what is in your way.'],
    ['Your young', 'When your animal has young, the card shows them, and the end screen lists every litter you raised.'],
    ['Log feed', 'Small things go in the log under the scene, so you can keep playing.\n\nNew things are marked NEW the first time. Tap any line to read more.\n\nEverything you have met is in the Field guide.'],
    ['Flashcard', 'A card stops the game only when something needs you: a threat, a hurt, young born, or the end of a life.\n\nTap to go on.'],
    ['Action hints', 'Tap an action\'s ⓘ to see what it does. During a threat, each choice shows its odds or the stat it tests.\n\nA greyed-out action always says why.'],
    ['Sheets', 'Status, Map and the Turn log open over the screen when you need them. Close them to get back to play.'],
    ['Keys', 'Number keys pick an action. Enter, Space or Esc dismiss a card. Esc closes a sheet.'],
    ['Food menu (2.1.0)', 'Tap your eat button to choose a food for this place, season and weather.\n\nEach food fills you by a different amount and costs Energy. Some leave you exposed, some keep you safer.\n\nYour last pick gets its own button. You can also tap a food in the scene. If only scraps are left, move on.'],
    ['Rest lengths (2.1.0)', 'Nap rests one turn, and Rest plays three.\n\nDeep sleep plays five turns. It needs cover and a full belly, and heals the most, but a hunter finds you more easily.\n\nTap your animal in the scene to rest.'],
    ['Weather (2.1.0)', 'The chip in the top bar shows the weather.\n\nRain, mist, cold and snow come for a few turns and change which foods are worth eating. Mist hides you while you eat, and cold makes eating cost more Energy.\n\nTap the chip to read more.'],
    ['Rank and herd', 'When you win or lose a rank, or the herd loses or gains a member, the card stops to show it, and the goal counter in the top bar glows green for a step up or red for a setback.'],
    ['Tapping the scene', 'Tap a food in the scene to choose it and again to eat it, tap your animal to rest, and tap a hunter to see what it is and how it stacks up against you.'],
    ['⏩ One tap keeps going', 'A food you pick and Rest keep going turn after turn from one tap, for every animal.\n\nRest plays its three turns, and eating stops once Food is full.\n\nNurse until weaned plays all the turns left until the young are weaned.\n\nIt stops for anything that needs you: a threat, a mate, a windfall worth a look, lost Health, or Food or Energy dropping into the red.\n\nIn your first few lives it also stops for anything you have not met before.\n\nIf something cut it short, the card says Interrupted and why, and waits for you.'],
    ['Quiet turns', 'A turn where nothing happens makes the next one livelier: after a quiet turn or two, a scent on the wind, a small find of food or a change in the weather becomes much more likely.'],
  ] },
  { id: 'meters', title: 'Meters', items: [
    ['Health', 'At 0 you die. Resting heals. So does being well fed: with Food at 60 or more you heal 1 Health every few turns, and the card says so.'],
    ['Food', 'Food drains every turn. Eat to fill it.\n\nAmber is hungry, red is starving. At 0, you lose Health every turn.'],
    ['Energy', 'Moving, fleeing, hunting and foraging cost Energy. Rest to get it back.\n\nLow on Energy, you cannot bolt or travel.\n\nRun out, and every turn costs Health until you rest.'],
    ['Safety', 'How calm this place is. Predators nearby push it down, and low Safety makes threats more likely.'],
    ['Scene bars', 'Health, Food, Energy and Safety always show as thin bars under the scene. Amber means low, red means critical.'],
    ['Status button', 'Status names what needs you most: Hurt, Hungry, Tired or Exposed.\n\nAmber is a warning. Red means act now.\n\nOpen it to see what to do.'],
  ] },
  { id: 'stats', title: 'Stats and Gene Points', items: [
    ['The six stats', 'Mobility (flee, chase), Strength (fight, hunt, challenge), Health (hit points, shaking off sickness), Stamina, Intelligence and Senses (hide, warn, lead).'],
    ['Gene Points', 'Earned per species: 2 for every life, 3 more for a win. Spend them before a life to raise stats up to the species cap.'],
    ['Upkeep', 'Every point above the starting value has a price: Food used faster, more Energy use, or a longer childhood. The prep screen shows the exact cost.'],
    ['Refunds', 'Lowering a stat below its starting value gives a Gene Point back, so lopsided builds are possible.'],
    ['Life stages', 'Juvenile, adult, elder. Juveniles are weaker and cannot breed or challenge. Elders slow down.'],
    ['Leading the herd (deer)', 'Follow the herd toward the Sheltered Glen to build rank.\n\nOnce you lead (rank 1), lead the herd and settle it in the Glen.\n\nIf you sense danger ahead, go on, or go round by a safe place. Going round takes longer but still builds rank.'],
    ['Nesting (mouse)', 'A mouse wins by raising two litters.\n\nNest only where there is cover. Open Meadow and Shallow Ford are too exposed.\n\nBe well fed and rested before you mate, then stay at the nest until the pups are weaned.'],
  ] },
  { id: 'species', title: 'Species', items: [
    ['Hare', 'A fast grazer of the open meadow.\n\nRaise one litter and live a full year to win.\n\nLeverets are born anywhere and hide while you roam. Come back to feed them.\n\nLying flat works best in winter, when your coat matches the snow.'],
    ['Moose', 'The biggest browser in the forest. Slow, and always hungry.\n\nWin the autumn rut: beat two rivals in one autumn.\n\nKick away a lone wolf, but avoid packs. At the river, swim to escape.'],
    ['Tiger', 'A lone hunter of the forest. Pick a tigress or a male.\n\nTigress: mark a territory and call for a mate there. Carry the cubs, make a den in thick cover, nurse them, then make two kills with them to win. Wild dogs may come near the den: stand your ground or move the cubs.\n\nMale: mark two places away from your mother\'s ground, and walk through them to keep them. When a tigress\'s scent turns up there, court her. Two litters win.\n\nHunt deer from cover. Rival tigers will test you: give way and you lose your territory.'],
    ['Hawk', 'A hunter in the sky.\n\nFly far and fast, and take to the air when danger is on the ground.\n\nHunt small prey on open ground, or stoop on a hare for a big meal.\n\nSoar to see every hunter around and line up your next dive.\n\nOn the ground a fox can catch you. In the air, rival hawks and crows come for you.\n\nTo win, nest high in spring or summer, then feed your chicks until they fledge. Stay close: a rival may raid the nest.'],
    ['Mayfly (hidden)', 'One day of life, and no eating.\n\nRest through the day: resting gives back only half the Energy.\n\nAt dusk the swarm rises over the river. Dance to find a mate, then lay your eggs on the water.\n\nSwallows and trout hunt the swarm.'],
    ['Dormouse (hidden)', 'A round, sleepy forager.\n\nEat past full to store Fat, then hibernate under thick cover in autumn or winter.\n\nStore enough to reach spring, or you never wake. Wake in spring to win.'],
  ] },
  { id: 'threats', title: 'Threats and odds', items: [
    ['Contested roll', 'When you hide, bolt, fight or hunt, your number is compared with the other animal\'s. Even is 50%. Each point of difference moves it 8 points, never below 5% or above 95%.'],
    ['Who attacks', 'Only a hunter at your place can attack you, and the more hunters there are, the likelier a threat is. Any of them may come for you: a mouse can meet a hawk, a fox or a wolf pack passing through.'],
    ['Cover', 'Thick cover helps you hide and bolt. Open ground helps hawks. A mouse can only nest where there is cover.'],
    ['Odds on buttons', 'From account level 2 the chance is shown on each risky action. Before that the button names the stat it tests.'],
    ['Caught resting', 'A hunter may find you asleep. Good Senses and thick cover help you wake in time.\n\nCaught sleeping, you cannot bolt. Rest where it is safe.'],
    ['Seasons', 'Six turns each. Winter cuts food, drains more, and harsh ground (Windy Ridge) costs Health every turn. The Sheltered Glen is safe from cold.'],
  ] },
  { id: 'map', title: 'The map', items: [
    ['Places and paths', 'The world is eight places joined by paths. Travel moves you one path at a time.'],
    ['Minimap', 'The map shows where you are and the places around you. Tap the small map on the scene to open the big one.\n\nOn the big map, a white ring marks a place one move away: tap it to go there. Places you have not seen stay under cloud.'],
    ['Sight tier', 'From 0 to 3. Higher tiers show danger, food and predators further away. It grows with account level, species mastery, high Senses, Keen Nose and a well-filled codex.'],
    ['Pixel scene', 'The picture under the top bar: your animal, your herd or pack, and whatever is hunting you, in the place and season you are in. Name tags mark you and the threat. Settings has a Classic view if you prefer the original.'],
    ['Markers', 'The dot on a place shows danger next door: green safe, yellow wary, red dangerous, grey not known yet.\n\nThe pips on a name show how much there is to eat, here and (from Sight 2) next door. A snowflake marks ground that kills in winter. A star marks your goal. A nest marks cover for a mouse.'],
  ] },
  { id: 'meta', title: 'What carries over', items: [
    ['Account level', 'XP from every life. Levels unlock perks: odds on buttons, a birth reroll, a second mutation slot, wider sight.'],
    ['Mutations', 'Small passive abilities with a price: Zigzag, Keen Nose, Thick Coat. Pick one before a life (two from level 4). After enough uses a mutation reaches Tier II.'],
    ['Signature mutations', 'Each species has one mutation of its own, such as Burrow Dash for the mouse or Razor Talons for the hawk. It opens on your second life as that species and uses the same slots as the others.'],
    ['Codex', 'What you know about each animal, 0 to 100. Spotting, escaping, watching and beating a species all add to it. Dying to it adds least.'],
    ['Mastery', 'Grows with time lived as a species. It widens your sight when you play that species.'],
    ['Unlocking species', 'Mouse and deer are open from the start. Each win, and each animal you learn, opens another.\n\nHare: win as a mouse. Moose: master the deer. Wolf: learn wolves, or win as a deer. Tiger: win as a wolf. Hawk: learn hawks as a mouse or hare.\n\nSome species are hidden. Live a life in an unusual way to find them. The hints give a clue.'],
    ['Birth luck', 'Season, Start and Place are rolled for each life. Luck shifts the odds; it does not decide the life.'],
  ] },
  { id: 'saves', title: 'Saves', items: [
    ['Where your progress lives', 'On this device, in this browser or app. It is never sent anywhere. Clearing site data, or uninstalling the app, erases it.'],
    ['Play log', 'The game keeps a log of your last 5 lives on this device, to help fix bugs.\n\nNothing is sent unless you send it from Send feedback.\n\nA sent log is deleted after 90 days.'],
    ['Sound', 'Each place has its own sounds, and the menus have music. Turn either off in Settings.'],
    ['Privacy', 'No account and no ads.\n\nPlays are counted anonymously on the website. Turn it off in Settings.\n\nNothing else leaves your device unless you send a log.\n\nThe full policy is at species.startswithakshay.workers.dev/privacy.'],
    ['Save code', 'Settings can copy your progress as a save code. Paste it on another device, or keep it somewhere safe as a backup.'],
    ['Offline', 'Once loaded, the game works without a connection. Add it to your home screen to play it like an app.'],
  ] },
  { id: 'credits', title: 'Credits', items: [
    ['TierZoo', 'Mayfly is built on the foundation laid by TierZoo, the YouTube series by Patrick "Patch" Lacey that explains evolution as if animals were players choosing builds in a game. The idea for this game comes from there. Find it at tierzoo.com.'],
    ['Independent', 'Mayfly is a fan-made game. It is not affiliated with or endorsed by TierZoo.'],
    ['Made by', 'Mayfly.'],
  ] },
];

/**
 * 2.8.0 board build: each place is a board you walk spot by spot and cross at its edges, so the entries about the
 * Travel button and the corner map are swapped for these. An empty text drops the entry.
 */
const BOARD_TEXT: Record<string, [string, string] | null> = {
  'Food menu (2.1.0)': ['Food menu', 'Tap your eat button, or your own spot on the board, to choose a food for this place, season and weather.\n\nEach food fills you by a different amount and costs Energy. Some leave you exposed, some keep you safer.\n\nYour last pick is first on the menu, and a carcass shows there too when there is one.\n\nWhen a hunter comes, tap a food in the scene twice to keep eating. It is a gamble.'],
  'Hawk': ['Hawk', 'A hunter in the sky.\n\nFly far and fast: tap a place on the board twice to fly there. In World, you can fly two places off. Take to the air when danger is on the ground.\n\nHunt small prey on open ground, or stoop on a hare for a big meal.\n\nSoar to see every hunter around and line up your next dive.\n\nOn the ground a fox can catch you. In the air, rival hawks and crows come for you.\n\nTo win, nest high in spring or summer, then feed your chicks until they fledge. Stay close: a rival may raid the nest.'],
  'Rest lengths (2.1.0)': ['Rest lengths', 'Nap rests one turn, and Rest plays three.\n\nDeep sleep plays five turns. It needs cover and a full belly, and heals the most, but a hunter finds you more easily.\n\nTap Rest to pick how long.'],
  'Weather (2.1.0)': ['Weather', 'The chip in the top bar shows the weather, and it shows over the board too.\n\nRain, mist, cold and snow come for a few turns and change which foods are worth eating. Mist hides you while you eat, and cold makes eating cost more Energy.\n\nTap the chip to read more.'],
  'Tapping the scene': ['Tapping the board and the scene', 'Tap your own spot to see what to eat here. Tap any other spot to see it, and again to walk or cross there.\n\nWhen the scene is up and a hunter comes, tap a food twice to keep eating, or tap the hunter to see how it stacks up against you.'],
  'Leading the herd (deer)': ['Leading the herd (deer)', 'Follow the herd toward the Sheltered Glen to build rank. The herd walks three spots a turn to the edge that faces the next place, then crosses. The goal says about how many turns the Glen is.\n\nOnce you lead (rank 1), lead the herd and settle it in the Glen.\n\nIf you sense danger ahead, go on, or go round by a safe place. Going round takes longer but still builds rank.'],
  'Sheets': ['Sheets', 'Status and the Turn log open over the screen when you need them. Close them to get back to play.'],
  'Energy': ['Energy', 'Moving, fleeing, hunting and foraging cost Energy. Rest to get it back.\n\nLow on Energy, you cannot bolt or walk far.\n\nRun out, and every turn costs Health until you rest.'],
  'Places and paths': ['Places', 'The world is eight places. Each place fills the board, and you walk around it spot by spot.'],
  'Minimap': ['Walking and crossing', 'A bright ring marks each spot you can reach this turn. Tap one to pick it, and tap it again to walk there. Walking costs a little Energy, and you can go two spots in one turn.\n\nNear an edge you can see the place next door. Tap one of its spots twice to cross over. If you are not at that edge yet, you walk toward it first.\n\nHawks fly straight to the place they pick.'],
  'Pixel scene': ['Pixel scene', 'The picture on the back of the board. The board flips over to it when something happens: a hunter near, a mate, your young, a hunt, a card. It shows your animal, your herd or pack, and whatever is hunting you, in the place and season you are in.'],
  'Markers': ['Reading the board', 'Each spot shows its own danger, food and cover.\n\nAmber means take care, and red with stripes means danger. Clumps of plants show food: more clumps, more to eat. Leaves show cover: the more leaves, the better you hide.\n\nA heart marks a mate nearby.'],
};
const WORLD_ENTRY: [string, string] = ['The world', 'World at the top left shows all eight places, with yours in the middle. You can also swipe left to see it and swipe right to come back.\n\nPlaces you have not seen stay hidden in fog.'];

const SECTIONS = PHASER_MAP ? BASE_SECTIONS.map((sec) => {
  const items = sec.items.map(([term, text]): [string, string] | null => (term in BOARD_TEXT ? BOARD_TEXT[term] : [term, text]))
    .filter((it): it is [string, string] => !!it);
  if (sec.id === 'map') items.splice(2, 0, WORLD_ENTRY);
  return { ...sec, title: sec.id === 'map' ? 'The board and the world' : sec.title, items };
}) : BASE_SECTIONS;

/** Guide entries that name a hidden species, shown only once it is found (2.0.1). */
const HIDDEN_TERM: Record<string, HiddenId> = { 'Mayfly (hidden)': 'mayfly', 'Dormouse (hidden)': 'dormouse' };

export function Guide(p: { onClose: () => void; closeLabel: string; found?: Partial<Record<HiddenId, boolean>> }) {
  const [open, setOpen] = useState<string>('loop');
  return (
    <div className="screen pad stack" data-screen="guide">
      <ScreenHead title="How to play" onBack={p.onClose} />
      {SECTIONS.map((s) => (
        <div key={s.id} className="guidesec">
          <button type="button" className="btn guidehead" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? '' : s.id)}>
            <span>{s.title}</span><span className="guidesign" aria-hidden="true">{open === s.id ? '−' : '+'}</span>
          </button>
          {open === s.id && (
            <dl className="guidelist">
              {s.items.filter(([term]) => !HIDDEN_TERM[term] || p.found?.[HIDDEN_TERM[term]]).map(([term, text]) => (
                <div key={term}><dt>{term}</dt><dd>{text.split('\n\n').map((para, i) => <p key={i}>{para}</p>)}</dd></div>
              ))}
            </dl>
          )}
        </div>
      ))}
      <button className="btn primary center" onClick={p.onClose}>{p.closeLabel}</button>
    </div>
  );
}
