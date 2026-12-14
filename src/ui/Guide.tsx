import { PixelHeading } from './pixel/PixelText';
import { useState } from 'react';
import type { HiddenId } from '../engine/types';

// How to play: the short in-game version of GLOSSARY.md. Keep the two in step when a term changes.

const SECTIONS: { id: string; title: string; items: [string, string][] }[] = [
  { id: 'loop', title: 'The loop', items: [
    ['One life at a time', 'You live as one animal from birth until it wins, dies, or grows old. Most lives are 24 to 36 turns.'],
    ['Dying is progress', 'Every life pays out: account XP, Gene Points for that species, mastery, and codex knowledge. The next life starts with more options.'],
    ['Goals', 'Each species wins differently. Field Mouse: wean two litters, and mice nest only under cover. Deer: rise to lead the herd, then bring at least 6 of them to the Sheltered Glen in winter. Wolf: become pack alpha. The others are under Species.'],
    ['Your legacy', 'The screen after a life ends. It shows what you earned and what changed.'],
  ] },
  { id: 'turn', title: 'A turn', items: [
    ['Turn', 'Pick one action. The world then moves on: time passes, something may happen, and the next turn begins.'],
    ['The Play screen', 'Everything you need each turn fits on one screen. The top bar has Menu, where and when you are, your goal counter, the Status button and ?. Then the scene, the event, and the action buttons at the bottom. Details open in sheets when you ask for them.'],
    ['Goal counter', 'Your progress in the top bar: Litters 1/2 for the mouse, Rank and Herd for the deer, Rank for the wolf, and each new species its own count. Tap it for the Goal sheet: each stage of your goal, where you are, and what is stopping you from the next stage right now. The first time you finish a stage, the card shows the whole goal as a checklist with that stage ticked, also when one tap was playing turns for you. When a goal hangs on a season (the deer\'s winter, the moose\'s rut, the hawk\'s nesting summer, the dormouse\'s sleep) and time is short, the counter turns amber and shows the turns left, such as Winter: 4 left. A deer\'s goal counts at any point in winter.'],
    ['Your young', 'When your animal has young, the card shows them, and the end screen lists every litter you raised.'],
    ['Log feed', 'A routine turn is one line under the scene: what you did, what changed, and anything small that happened. The newest line is brightest, and the bars show the change. Something you meet for the first time says NEW and gives its full text; after that it is one short line. Tap a line to read all of it. Every event you have met is in the Field guide, at the bottom of the Turn log.'],
    ['Flashcard', 'A card over the scene only when something needs you: a threat, a hurt, young born, or the end of a life. It waits for a tap, Enter or the Continue button. Details opens the Turn log.'],
    ['Action hints', 'On a calm turn, tap an action\'s ⓘ to read what it does in the line above the buttons. During a threat every button shows its odds or the stat it tests. A greyed-out action always says why.'],
    ['Sheets', 'Panels that open over the screen. Status opens from the Status button, Map from the small map in the scene, and Turn log from the Log button above the actions. The Turn log is newest first: the turn that just began, the result of your last action, then earlier turns. Esc or ✕ closes a sheet.'],
    ['Keys', 'Number keys pick an action. Enter, Space or Esc dismiss a card. Esc closes a sheet.'],
    ['Food menu (2.1.0)', 'Tap your eat button (Forage, Graze, Browse or Hunt) and it flips to a menu of up to four foods for this place, season and weather. Each line shows the Food it gives, the Energy it costs, and whether it leaves you exposed or safer. Your last pick sits on top, and also gets its own button beside the eat button, such as Strip bark or Pounce on voles. Pick with a tap or a number key; Back or Esc closes the menu. A plant eater always has a second pick: Take a quick bite, small but cheap. Where the place is picked bare or nothing of yours grows, it reads Make do with scraps instead: a sign to move on. The foods also appear in the scene: tap one to pick it, and tap it again to eat.'],
    ['Rest lengths (2.1.0)', 'Rest flips to three choices. Nap is one turn. Rest plays three turns and stops only if a threat is spotted. Each animal\'s deep sleep (Curl up tight, Bed down, Lie low in your hollow, Sleep off a big meal, Roost high, Long doze) plays five turns: it needs cover and a full belly, heals more and restores more Energy, but a hunter finds you more easily. Pausing a deep sleep wakes you groggy. Tap your animal in the scene to open Rest.'],
    ['Weather (2.1.0)', 'The chip in the top bar shows the weather. Spring and autumn are Fair, summer Warm and winter Frost. Rain, mist, cold and snow come as spells of a few turns: rain spoils seeds and grass but brings up worms and grubs, mist hides you while you eat, cold makes every food cost 2 more Energy, and snow buries grass and seeds. Tap the chip to read the current weather.'],
    ['Rank and herd', 'When you win or lose a rank, or the herd loses or gains a member, the card stops to show it, and the goal counter in the top bar glows green for a step up or red for a setback.'],
    ['Tapping the scene', 'Tap a food in the scene to choose it and again to eat it, tap your animal to rest, and tap a hunter to see what it is and how it stacks up against you.'],
    ['⏩ One tap keeps going', 'A food you pick and Rest keep going turn after turn from one tap, for every animal, so you are not tapping the same button over and over. Rest plays its three turns, and eating keeps going until Food is full, the food runs out, a better food appears or the menu changes. Nursing is your choice: Nurse plays one turn, and Nurse until weaned plays all the turns left until the young are weaned. It keeps going through small things, such as a scent on the wind or a passing storm, and lists them in the feed. It stops for anything that needs you: a threat, a mate, a windfall worth a look, lost Health, or Food or Energy dropping under 20 (into the red). If you tap again while Food or Energy is already in the red, that is your choice: it keeps going until you next lose Health. A threat is never played for you. The turns go by in fast forward, the sun or the moon rising and setting once for each one, and ⏸ Pause stops it after the turn going by. A card then says how many turns passed and what changed. If something cut it short, the card says Interrupted and why, and waits for you.'],
    ['Quiet turns', 'A turn where nothing happens makes the next one livelier: after a quiet turn or two, a scent on the wind, a small find of food or a change in the weather becomes much more likely.'],
  ] },
  { id: 'meters', title: 'Meters', items: [
    ['Health', 'At 0 you die. Resting heals. So does being well fed: with Food at 60 or more you heal 1 Health every few turns, and the card says so.'],
    ['Food', 'How well fed you are. Full when you have eaten well; it drains a little every turn and fills when you eat. Green is fed, amber is hungry (below 30), and red and blinking is starving (below 15). At 0 you lose Health every turn. The acorn beside it empties as you get hungrier.'],
    ['Energy', 'Spent by moving, fleeing, hunting and foraging. Rest to recover. With too little you cannot bolt or travel. The turn warns you as it drops to 20 and again near 10. At 0 you can still eat, but every turn you begin with no Energy costs Health: 1 the first turn, 2 the next, then 3, until you rest.'],
    ['Safety', 'How calm this place is. Predators nearby push it down, and low Safety makes threats more likely.'],
    ['Scene bars', 'Health, Food, Energy and Safety are always on show as thin bars in a strip under the scene, each with its number, so they never cover an animal. A bar turns amber when it runs low and red when it is critical.'],
    ['Status button', 'Names the meter that most needs you: Hurt (Health at a third or less), Hungry (Food below 30), Tired (Energy below 25; Exhausted at 0, when it costs Health every turn) or Exposed (Safety below 30). Amber is a warning; red and pulsing means act now. +1 or more means other meters need you too. Tap it for the Status sheet: what to do about each warning, all four meters, your life stage, the six stats and the goal.'],
  ] },
  { id: 'stats', title: 'Stats and Gene Points', items: [
    ['The six stats', 'Mobility (flee, chase), Strength (fight, hunt, challenge), Health (hit points, shaking off sickness), Stamina, Intelligence and Senses (hide, warn, lead).'],
    ['Gene Points', 'Earned per species: 2 for every life, 3 more for a win. Spend them before a life to raise stats up to the species cap.'],
    ['Upkeep', 'Every point above the starting value has a price: Food used faster, more Energy use, or a longer childhood. The prep screen shows the exact cost.'],
    ['Refunds', 'Lowering a stat below its starting value gives a Gene Point back, so lopsided builds are possible.'],
    ['Life stages', 'Juvenile, adult, elder. Juveniles are weaker and cannot breed or challenge. Elders slow down.'],
    ['Leading the herd (deer)', 'Follow moves you with the herd one step toward the Sheltered Glen and builds a little rank progress. Only the leader (rank 1) can Lead the herd, and lead and settle the herd in the Glen. When you can see danger on that next step, or the wind or a stir in your sleep has just told you of it, the button flips over to a warning. Go on, or go round by a safe place next door. Going round takes a little longer but builds your rank progress, just as leading does.'],
    ['Nesting (mouse)', 'Once grown, a mouse wins by raising two litters. Mice nest only where there is cover to hide the pups: Clover Field, Birch Edge, Deep Pines, Reed Bank, Windy Ridge and the Sheltered Glen. Open Meadow and Shallow Ford are too open. Go to a place with cover, then press Find a mate and nest. You need Food 35 and Energy 15. You do not have to wait for a mate to call; one that does only adds a pup. Then nurse the litter for 3 turns without leaving.'],
  ] },
  { id: 'species', title: 'Species', items: [
    ['Hare', 'A fast grazer of the open meadow. Win by raising one litter of leverets and living a full year (24 turns). Hares have their young anywhere, even in the open, and the leverets lie hidden while you travel: come back to the place they were born to feed them 3 times. Lying flat in your form works best in winter, when your coat matches the snow, and worst in spring.'],
    ['Moose', 'The biggest browser in the forest, and slow: each move costs 2 more Energy, and it eats a lot. Win the autumn rut by beating two rival bulls (Strength 8, then 10) in one autumn; the count starts again each year. A moose can kick a lone wolf away, but every extra wolf makes that harder. At the river it can swim to escape (Stamina against the wolves\' speed).'],
    ['Tiger', 'A lone hunter of the forest. Win by marking one place as your territory, then mating three times there. Marking costs 6 Energy. Calling for a mate needs Food 50 and Energy 20. A tigress answers a little under half the time: mating costs 10 Energy and two turns pass before another comes by, and an unanswered call costs 6 Energy. Stalk deer uses Senses and Strength, and cover helps. Rival tigers come to test a tiger with territory: give way and you lose a marked place.'],
    ['Hawk', 'A hunter in the sky, and the first animal that flies. Fly moves you next door, or up to two paths away in one flight (more Energy, but less than walking). Dive on small prey uses Senses and Mobility, and open ground helps. Stoop on a hare is a big meal on open ground (Mobility and Strength against 7), with a chance of a hard landing. Soar on rising air: next turn you see every hunter around, nothing on the ground can reach you, and your next dive is better aimed. On the ground a fox can catch you; in the air, rival hawks and mobbing crows come for you. Take to the air to escape. Win by building a nest high up (Deep Pines, Birch Edge, Windy Ridge or the Sheltered Glen) in spring or summer, with Food 40 and Energy 20, then feeding the chicks 5 times until they fledge. Each feed shares your catch: Food -6. A rival hawk may raid the nest while you are away.'],
    ['Mayfly (hidden)', 'One day of life, never eating. Morning, afternoon, dusk, then night. From dusk (turn 6) the swarm rises over the river: Dance in the swarm to find a mate (Mobility against 6), then lay your eggs on the water. Swallows and trout hunt the swarm. Resting gives back only half as much Energy.'],
    ['Dormouse (hidden)', 'A round, sleepy forager. Eat past full to store Fat. In autumn or winter, under thick cover, Curl up and hibernate: the sleep to spring burns 5 Fat a turn, and if your Fat runs out first you never wake. In thinner cover a fox may dig you out. Wake in spring to win.'],
  ] },
  { id: 'threats', title: 'Threats and odds', items: [
    ['Contested roll', 'When you hide, bolt, fight or hunt, your number is compared with the other animal\'s. Even is 50%. Each point of difference moves it 8 points, never below 5% or above 95%.'],
    ['Who attacks', 'Only a hunter at your place can attack you, and the more hunters there are, the likelier a threat is. Any of them may come for you: a mouse can meet a hawk, a fox or a wolf pack passing through.'],
    ['Cover', 'Thick cover helps you hide and bolt. Open ground helps hawks. A mouse can only nest where there is cover.'],
    ['Odds on buttons', 'From account level 2 the chance is shown on each risky action. Before that the button names the stat it tests.'],
    ['Caught resting', 'A threat that arrives while you rest may catch you asleep. Your Senses and the cover around you, against the hunter\'s senses, decide whether you wake in time. If you do, you have every choice as usual. If not, you cannot bolt, and hiding or fighting is harder. Keen Nose always wakes you.'],
    ['Seasons', 'Six turns each. Winter cuts food, drains more, and harsh ground (Windy Ridge) costs Health every turn. The Sheltered Glen is safe from cold.'],
  ] },
  { id: 'map', title: 'The map', items: [
    ['Places and paths', 'The world is eight places joined by paths. Travel moves you one path at a time.'],
    ['Minimap', 'A small copy sits in the top-left corner of the scene; tap it for the Map sheet. There your place is ringed in yellow. Tap a neighbouring place to travel there. Each place is painted in its own terrain, and trails join the places you can walk between. Places under cloud, marked ?, are ones you have not visited and cannot see yet. The sheet also shows food here, your sight tier and your neighbours.'],
    ['Sight tier', 'From 0 to 3. Higher tiers show danger, food and predators further away. It grows with account level, species mastery, high Senses, Keen Nose and a well-filled codex.'],
    ['Pixel scene', 'The picture under the top bar: your animal, your herd or pack, and whatever is hunting you, in the place and season you are in. Name tags mark you and the threat. Settings has a Classic view if you prefer the original.'],
    ['Markers', 'A coloured ring shows danger next door (green calm, amber wary, red dangerous). A dot on the corner map means a neighbour is wary or dangerous. A snowflake marks ground that is deadly this winter. A star marks where your goal lies. For a mouse, a little nest marks a place with cover, where it can nest. When you travel, each place also says whether a mouse can nest there.'],
  ] },
  { id: 'meta', title: 'What carries over', items: [
    ['Account level', 'XP from every life. Levels unlock perks: odds on buttons, a birth reroll, a second mutation slot, wider sight.'],
    ['Mutations', 'Small passive abilities with a price: Zigzag, Keen Nose, Thick Coat. Pick one before a life (two from level 4). After 10 uses a mutation reaches Tier II.'],
    ['Codex', 'What you know about each animal, 0 to 100. Spotting, escaping, watching and beating a species all add to it. Dying to it adds least.'],
    ['Mastery', 'Grows with time lived as a species. It widens your sight when you play that species.'],
    ['Unlocking species', 'Mouse and deer are open from the start. Hare: win a life as a mouse. Moose: reach Deer mastery level 2. Wolf: fill the Wolf codex entry, or win a life as a deer. Tiger: win a life as a wolf. Hawk: fill the Hawk codex entry (spot, hide from and escape hawks as a mouse or a hare). Some species are hidden: live a life in an unusual way to find each, and from then on you can play it. The hints on the species screen give a clue. Species you have not unlocked show in the picker as a dark shape.'],
    ['Birth luck', 'Season, Start and Place are rolled for each life. Luck shifts the odds; it does not decide the life.'],
  ] },
  { id: 'saves', title: 'Saves', items: [
    ['Where your progress lives', 'On this device, in this browser or app. It is never sent anywhere. Clearing site data, or uninstalling the app, erases it.'],
    ['Play log', 'The game keeps a log of your last 5 lives on this device, to help track down bugs. Each turn\'s story is in plain words: where you were, your meters, what you faced, what you chose and what happened. The game\'s own workings (dice rolls and odds, where every hunter was) and the buttons you tapped are sealed, so only the developer can read them. It is never sent on its own. On the Send feedback screen, Send log sends one life\'s log, with your note, to the game\'s server and shows a reference code you can quote. The server deletes it after 90 days and does not store your network address. Share log and Copy log send it your own way instead, and Clear logs deletes the logs on this device. Erase save deletes them too.'],
    ['Sound', 'Actions, results and arrivals each have a sound, the menus have music and every place has its own background. Settings turns sound effects and music off separately; the Sound on / Sound off toggle on the main menu does both. On iPhone the silent switch keeps the game quiet.'],
    ['Privacy', 'No account and no ads. On the website, plays are counted anonymously (species, how long a life lasts, how it ends, where you stop), with no name and no account; turn it off in Settings > Privacy. Apart from that, the only thing that leaves your device is a play log you choose to send with Send log. The full privacy policy is at species.startswithakshay.workers.dev/privacy.'],
    ['Save code', 'Settings can copy your progress as a save code. Paste it on another device, or keep it somewhere safe as a backup.'],
    ['Offline', 'Once loaded, the game works without a connection. Add it to your home screen to play it like an app.'],
  ] },
  { id: 'credits', title: 'Credits', items: [
    ['TierZoo', 'Mayfly is built on the foundation laid by TierZoo, the YouTube series by Patrick "Patch" Lacey that explains evolution as if animals were players choosing builds in a game. The idea for this game comes from there. Find it at tierzoo.com.'],
    ['Independent', 'Mayfly is a fan-made game. It is not affiliated with or endorsed by TierZoo.'],
    ['Made by', 'Mayfly.'],
  ] },
];

/** Guide entries that name a hidden species, shown only once it is found (2.0.1). */
const HIDDEN_TERM: Record<string, HiddenId> = { 'Mayfly (hidden)': 'mayfly', 'Dormouse (hidden)': 'dormouse' };

export function Guide(p: { onClose: () => void; closeLabel: string; found?: Partial<Record<HiddenId, boolean>> }) {
  const [open, setOpen] = useState<string>('loop');
  return (
    <div className="screen pad stack" data-screen="guide">
      <PixelHeading text="How to play" />
      {SECTIONS.map((s) => (
        <div key={s.id} className="guidesec">
          <button type="button" className="btn guidehead" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? '' : s.id)}>
            <span>{s.title}</span><span className="dim">{open === s.id ? '−' : '+'}</span>
          </button>
          {open === s.id && (
            <dl className="guidelist">
              {s.items.filter(([term]) => !HIDDEN_TERM[term] || p.found?.[HIDDEN_TERM[term]]).map(([term, text]) => (
                <div key={term}><dt>{term}</dt><dd>{text}</dd></div>
              ))}
            </dl>
          )}
        </div>
      ))}
      <button className="btn primary center" onClick={p.onClose}>{p.closeLabel}</button>
    </div>
  );
}
