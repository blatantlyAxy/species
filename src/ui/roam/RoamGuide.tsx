// How to play, for free roam (his note, Dec 27: every screen on one phone screen). The old guide explained the hex
// board and turns; this one says what the free-roam valley asks of you, one short line each, in plain words.
import { Icon, ScreenHead, type IconId } from '../Kit';

const ITEMS: { icon: IconId; title: string; text: string }[] = [
  { icon: 'paw', title: 'Walk', text: 'Push the stick, or use WASD or the arrows. Push further to trot.' },
  { icon: 'acorn', title: 'Eat', text: 'Food twinkles on bare patches. Stand on it and press the big button.' },
  { icon: 'drop', title: 'Drink', text: 'Drink at the river or the Glen\'s pool. Thirst tires you; no water costs Health.' },
  { icon: 'shield', title: 'Hunters', text: 'Tall grass hides food and danger. At dusk, wolf packs hunt deer, moose and tigers. When one finds you, time stops and you choose.' },
  { icon: 'star', title: 'Your goal', text: 'The yellow tag says what to do now. Tap it for the steps and the arrow.' },
  { icon: 'moon', title: 'Day and night', text: 'A day is about a minute, and each morning you are a day older. Sleep in cover.' },
  { icon: 'lens', title: 'The map', text: 'Tap the little map to see the Taiga: food, water, your kind, curious finds and your goal.' },
];

/** The lines themselves, for the title's How to play and the pause box in a life. */
export function RoamGuideList() {
  return (
    <dl className="roamguidelist">
      {ITEMS.map((it) => (
        <div key={it.title}><dt><Icon id={it.icon} size={16} />{it.title}</dt><dd>{it.text}</dd></div>
      ))}
    </dl>
  );
}

export function RoamGuide(p: { onClose: () => void; closeLabel?: string }) {
  return (
    <div className="screen pad stack roamguide" data-screen="guide">
      <ScreenHead title="How to play" onBack={p.onClose} />
      <p className="roamguidelead">Live one animal's life in the Taiga. Eat, drink, stay safe, and reach your goal.</p>
      <RoamGuideList />
    </div>
  );
}

/** Credits, from the title screen (his pick, Dec 29: Credits and Send feedback in their own row under Field notes). */
const CREDITS: { title: string; text: string }[] = [
  { title: 'TierZoo', text: 'Indie game inspired by TierZoo. Not affiliated with them, yet! TierZoo is the YouTube series that explains evolution as if animals were players choosing builds in a game. Find it at tierzoo.com.' },
  { title: 'Made by', text: 'Mayfly.' },
];
export function Credits(p: { onClose: () => void }) {
  return (
    <div className="screen pad stack roamguide" data-screen="credits">
      <ScreenHead title="Credits" onBack={p.onClose} />
      <dl className="roamguidelist">
        {CREDITS.map((it) => <div key={it.title}><dt>{it.title}</dt><dd>{it.text}</dd></div>)}
      </dl>
    </div>
  );
}
