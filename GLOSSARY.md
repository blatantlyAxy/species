# Species: glossary

Every in-game term, what it means, and how it works in the current build (v1.3.0).
The engine code is the source of truth. Items marked **Planned** are in the design doc but not built yet.

When you add a feature that introduces a new term, add it here in the same change.

## Contents

- [The loop](#the-loop)
- [Life and turns](#life-and-turns)
- [The Play screen](#the-play-screen)
- [Tutorial](#tutorial)
- [Stats](#stats)
- [Needs meters](#needs-meters)
- [Rolls and threats](#rolls-and-threats)
- [Birth](#birth)
- [Mutations](#mutations)
- [Account progression](#account-progression)
- [Codex and unlocks](#codex-and-unlocks)
- [Visibility tiers](#visibility-tiers)
- [Species goals](#species-goals)
- [World](#world)
- [Planned terms](#planned-terms)
- [Where the design doc and code differ](#where-the-design-doc-and-code-differ)

---

## The loop

**Run** — One life of one animal, from birth to win, death or old age. About 20 to 40 turns. Ends with a debrief.

**Life** — Same as a run. The account counts `lives` across all species.

**Respawn** — Starting a new run after one ends. The account, codex, Gene Points and mastery carry over; the animal does not.

**Debrief** — The screen after a run, reached from the **Your legacy** button: what killed you or what worked, then what the life opened (unlocks, a new mutation, mutation upgrades, perks), then Live again and Main menu. XP earned, Gene Points, mastery and codex gains fold under one Experience line below the buttons (2.6.13).

**Unlock flash** (the New species flash) — A full-screen gold flash ("New species: Wolf") shown just before the debrief when a run unlocks a species. It states the condition that triggered it. The debrief keeps its own unlock badge too.

**Payout** — What a run earns. See [Account XP](#account-progression) for the formula.

**Ending** — How a run closes. Three kinds:
- **Win**: the species goal is complete. XP ×2, +3 bonus Gene Points, and a speed bonus on feats.
- **Death**: killed, starved, frozen or sick. XP ×1. The killer gains a little codex familiarity.
- **Old age**: reached the species' maximum age without winning. XP ×1.2.

---

## Life and turns

**Turn** — One outing. A mouse turn is half a day, a deer or wolf turn is a full day. Each turn the game does upkeep, draws an event, lets you choose one action, resolves it, moves the world, then checks for death, victory and stage change.

**Event** — The one thing that happens at the start of a turn, drawn from a weighted table by species, biome, season, cover and age. A threat can only come from a hunter at your place (1.11.0), and more of them make one likelier. Kinds: threat, windfall, weather, hazard, social, sight and quiet. Only threats force a response; the rest are spent when the turn ends.

**Threat** — A predator event (hawk, fox, wolf pack, or a pack-mate rival). It replaces your normal action list with response options. See [Threat responses](#rolls-and-threats).

**Windfall** — A good event: seed fall, clover flush, berries, a fresh carcass. Foraging during a windfall feeds you 1.8× as much.

**Season** — Spring, Summer, Autumn, Winter, 8 turns each. A year is 32 turns. Where you start in the year comes from birth luck. Winter adds Hunger, adds Energy drain outside sheltered ground, and makes Windy Ridge dangerous.

**Life stage** — Juvenile, adult or elder. Juveniles get −1 Strength and Stamina. Elders get −1 Mobility and Stamina. Adulthood starts at the species' adult age, delayed by one turn for every point of Health or Intelligence you raised above baseline. Elder age is fixed per species.

**Maximum age** — The turn at which a run ends in old age: mouse 32, deer 40, wolf 40.

**Turn report** — The summary of one turn: what your action did, what changed when the next turn began, and a **NEW THIS TURN** tag on the new event. The [flashcard](#the-play-screen) shows the short version (one line and the meter chips). The whole report is in the Turn log.

---

## The Play screen

One screen that never scrolls, with everything important for the turn on it (since v1.3.0). "Screen" is kept for whole screens (menu, prep, birth, play, debrief); the parts of the Play screen are **panels**. Three panels are always on show; the other three open in [sheets](#the-play-screen) when you ask for them.

| Panel | Where | What it holds |
|---|---|---|
| **Top bar** | Top | Menu, the place (its blurb is a tooltip) with season and turn under it, the goal counter, the Status button, and ? (How to play). |
| **Environment panel** | Under the top bar | The pixel scene with the scene bars, the corner map and name tags, then the current event (with the **NEW THIS TURN** tag). The flashcard is laid over the scene. |
| **Actions panel** | Bottom | The hint line and the **Log** button, then the action buttons (or the travel picker). While a flashcard is up, a **Continue** button takes the place of the actions. |
| **Meters panel** | Status sheet | What each warning asks of you, the Health, Hunger, Energy and Safety bars, life stage, the six stats, and the goal line (with the nest for a mouse). |
| **Turn log panel** | Turn log sheet | Newest first: the turn that just began (upkeep, the new event, what it cost you), then the result of your last action (dimmer), then **Earlier**: the last three turns, each as a whole group. |
| **Surroundings panel** | Map sheet | Food here, your sight tier (tap it for an explanation), the minimap, and the neighbouring places with their danger and food markers. |

**Food menu** (2.1.0) — The list the eat button flips to: up to four foods for the place, season and weather, each with its Food, Energy cost and exposure (and odds for a hunt when odds are on). The last pick is on top and gets its own button beside the eat button, named after the food. Kinds: the **staple** (everyday meal), a **rich** one (more Food, more risk), a **safe** one (less Food, less exposed), a **poor** one, and **specials** such as a windfall. **Take a quick bite** is every plant eater's fallback: 2 Energy for a small meal, added whenever fewer than two foods are open. Where the place is picked bare or none of the animal's own food is there, it is called **Make do with scraps**.

**Goal moment** (2.1.0) — A rank won or lost, a herd-mate lost or gained, or a stage of your goal done for the first time this life. The turn's card holds and shows the change in green or red, with your whole goal as a checklist (☑ done, ☐ not yet, the new stage in bold). The goal counter glows as it updates, and one-tap play stops for it. A stage done during a one-tap run shows on its summary card the same way, and the card waits for you.

**Rest lengths** (2.1.0) — **Nap** (1 turn), **Rest** (3 turns, stops only for a threat) and each animal's **deep sleep** (5 turns: Curl up tight, Bed down, Lie low in your hollow, Sleep off a big meal, Roost high, Long doze). Deep sleep needs cover and enough Food, gives more Energy and Health, but makes being caught more likely; pausing it leaves you **groggy**.

**Weather chip** (2.1.0) — In the top bar after the season. Fair (spring, autumn), Warm (summer) and Frost (winter) are the defaults; **Rain**, **Mist**, **Cold** and **Snow** come as spells of 1 to 3 turns and change what each food gives and costs.

**Scene taps** (2.1.0) — Foods drawn in the scene can be tapped (first tap picks, second eats); tapping your animal opens Rest; tapping a hunter shows what it is and how it stacks up against you.

**Goal counter** — Your goal progress in a few characters, in the top bar: "Litters 1/2" for the mouse, "Rank 3 · Herd 7/8" for the deer, "Rank 4/6" for the wolf. Hover over it for the full goal line. Tapping it opens the **Goal sheet** (1.14.0): the whole goal, each stage marked done (✓), now (▶) or later, **What is stopping you now** (the blockers read from this turn, a threat first), and **Then** (what to tap when nothing is in the way). When the goal can no longer be reached in this life the sheet says so. The Status sheet keeps the goal line and a **Goal details** link to the same sheet. When a goal hangs on a season and time is short (2.1.0), the counter turns amber and shows the turns left, such as "Rank 3 · Winter: 4 left", and the Goal sheet says first what is still missing.

**Young** (1.14.0) — The litters your animal raises: mouse pups, hare leverets, tiger cubs, mayfly eggs, moose calves, hawk chicks (1.18.0). A card shows them at birth (and at weaning for mice) and waits for a tap. The debrief lists each litter and the total. Tiger, mayfly and moose counts are for show only and use no dice.

**Status button** — The button in the top bar that tells you when a meter needs attention. It names the most urgent [meter warning](#needs-meters): **Hurt**, **Hungry**, **Tired** or **Exposed**. Amber is a warning; red with a pulsing dot is critical (pulsing stops with reduced motion on). "+N" means N more meters need attention too. With nothing to report it reads **Status** with a green dot. Tapping it opens the Status sheet.

**Scene bars** — Health, Food, Energy and Safety as four thin bars in a strip under the pixel scene (along the ground in the emoji scene), two by two, each with its number, so every meter is always in view (Energy and Safety joined in 2.1.0). Energy and Safety turn amber under their warning lines (25 and 30) and red under the critical ones (10 and 15).

**Corner map** — A small copy of the minimap in the top-left corner of the scene. A dot on it means a neighbouring place is wary (amber) or dangerous (red). Tapping it opens the Map sheet. You cannot travel from the corner map itself.

**Sheet** — A panel that slides over the Play screen below the top bar, with its title and a ✕ to close it. Four exist: **Status** (from the Status button), **Goal** (from the goal counter, 1.14.0), **Map** (from the corner map) and **Turn log** (from the Log button or **Details** on a flashcard). Esc or ✕ closes a sheet. The Status button stays in view, so it also opens or closes the Status sheet over any other sheet. While a sheet is open, keys do nothing else. Opening any sheet clears the flashcard first, so a sheet always shows the newest turn. In the Map sheet, tap a neighbouring place to travel there. Sheets replaced the Log and Map tabs in v1.3.0.

**Hint line** — The line above the action buttons. On a calm turn each action with a hint has an **ⓘ** button; tapping it shows that action's hint (and why it is greyed out, if it is) in the hint line, and tapping it again hides it. Esc also hides it. During a threat there is no ⓘ: every button shows its own hint, which is its odds or the stat it tests, because the odds are the choice. A greyed-out action always says why on the button. While you pick where to travel, the hint line says "Where to? (Esc to cancel)".

**Flashcard** — The result of the action you just took, as a short card laid over the scene: a title, one line on what happened, and chips for how Health, Hunger, Energy and your herd changed. **Details** on the card opens the Turn log, which has the whole report. The title and colour follow the outcome: red "That hurt" or "Life over", green "Close call, survived" when you came through a threat, gold "Victory", amber when the world cost you Health (the title names the cause and the number, for example "Cold snap: -1 Health"), and the action's name on a quiet turn. The flashcard replaced the full-screen result flash in v0.5.1 and moved onto the scene in v1.3.0. From 1.15.0 only a moment that needs you gets one: a threat, a hurt, young born or weaned, or the end of a life. A routine turn goes in the Log feed instead.

**Log feed** — From 1.15.0, the short log under the scene: one line for each routine turn (what you did and how the bars changed) and for each small event, the last three shown, the newest brightest. A first-met event is marked NEW and gives its full text; after that it is one short line. Tap a line to read all of it.

**Field guide** — From 1.15.0, at the bottom of the Turn log: every event you have met, with its text as you first read it. Kept on the device with the account.

**Unlock hints** — From 1.15.0, a **Show unlock hints** button on the species screen shows what opens each locked species. Free for now; it is the one step a later version can tie to an optional ad.
- **Quiet cards** (no threat, no Health lost, no ending) fade by themselves after about a second. A thin bar shows the time left.
- **Held cards** (a threat, Health lost, death, victory or old age) wait for a tap, Enter, Space, Escape, or the **Continue** button in the Actions panel.
- **Number keys** skip any card. After a quiet card whose next turn is calm, the number key also picks that action. Otherwise it only dismisses the card, so you never choose blind against a threat.
- **Held panels**: while the card is up, the top bar, the scene and its bars and the event keep showing the turn you just left (the Status button already shows the new turn's warnings). They swap to the new turn as the card fades.
- With reduced motion on, the card disappears instantly instead of animating.

**New species flash** — The one remaining full-screen flash: gold, shown just before the debrief when a run unlocks a species. See [Unlock flash](#the-loop).

---

## Tutorial

New players learn in three intro cards, then through one-line tips the first time each mechanic appears, and the first death explains what to do next. Everything can be skipped, nothing blocks play, and the first death is never softened. All wording is a draft in a narrator-as-the-animal voice (first person, short sentences); the language pass will finalise it. All of it is saved on the account (`tutorial` in the save), so it carries across lives and species.

**Intro cards** — Three cards shown once, the first time you press Begin on a new account: *One life*, *Dying makes me stronger*, *Read the world*. Every card has a **Skip** button, which skips them all. Skipping does not change the first life. A save from before v0.6.0 that has already played a life never sees them.

**First life** — On a new account the first life is the field mouse for half of new players, and for the other half a random one of the field mouse, hare, deer and wolf (2.6.17, a split measured in PostHog; see ANALYTICS.md). A random first life opens its species for good and plays female. The first intro card shows that animal. The species and prep screens are skipped and the **Balanced** preset is applied (baseline stats, no mutation). The birth screen offers a **Customise your …** link to the prep screen; coming back from it keeps the same birth, so customising is not a free reroll. From the second life on, Begin opens the species screen and prep as usual.

**Tip** — A one-line hint in a dashed strip between the scene and the Actions panel, shown the first time its trigger happens. Only one shows at a time, and it never covers the buttons. A tip is marked seen when you act or tap **Got it**. Links on a tip: **?** opens How to play, **Got it**, and **Hide tips**.

| Tip | Trigger |
|---|---|
| First turn | The life has just begun, before your first action |
| Meter low | Hunger above 70, Energy below 25, or Health at a third of its maximum or less (the Status button's Hungry, Tired and Hurt warnings) |
| First predator | A threat is on the screen. The text lists the responses your species really has, and mentions the odds only once Odds Readout is unlocked |
| First flashcard | Your first flashcard. This card waits for a tap instead of fading by itself |
| First move to a new place | The turn after you travel, lead or follow. The text mentions the danger and food marks only if your sight tier is 1 or more |
| First time hurt | A turn that cost you Health |
| First season change | The turn a new season begins |

A flashcard on screen shows only its own tip. The other tips wait until the new turn is showing.

**Don't show tips** — A switch on the **Settings** screen (Menu, then Settings), and what **Hide tips** on a tip does. Turns off all tips. Turning it back off brings back only the tips you have not seen.

**First-death coaching** — A card at the top of the debrief ("What I take with me") after your first death, once ever. Three parts: what ended the life in one line, one suggestion tied to the cause, and what to think about when spending Gene Points on the next prep screen. Causes covered: hawk, fox, wolf pack, starvation, cold, sickness, a deer's kick, a pack-mate challenge, and a fallback. A win or old age does not use it up. It is separate from the tips, so Don't show tips does not hide it.

**Not included** — A scripted run, a separate practice life, forced steps, or an easier first life.

---

## Stats

Six stats, each with a species baseline and a species cap. Stats are set at birth and do not change during a life, apart from a rare birth quirk.

| Stat | What it does |
|---|---|
| **Mobility** | Fleeing, hunting, chasing. Points above baseline make moves and flights cost more Energy. |
| **Strength** | Fighting, challenges. Points above baseline raise Hunger. |
| **Health** | Maximum HP (3 + 1.5 × Health, rounded), resistance to sickness, faster healing. Points above baseline delay adulthood. |
| **Stamina** | Endurance. Points above baseline raise Hunger. |
| **Intelligence** | Challenging for herd rank. Points above baseline raise Hunger and delay adulthood. |
| **Senses** | Hiding, warning, spotting threats, seeing the world. Points above baseline raise Energy drain. |

**Baseline** — A species' default value for a stat.

**Cap** — The highest a stat can be raised for that species. A mouse can never out-muscle a wolf.

**Floor** — The lowest a stat can go: 1. Lowering a stat below baseline refunds a Gene Point, so you can build a brute, a sprinter or a thinker.

**Upkeep** — The price of raising a stat. Every point above baseline costs something each turn, so you cannot max everything. Strength, Stamina and Intelligence points together add 1 Hunger per turn for every 2 points. Senses points add 1 Energy drain per 2 points. Mobility points add 1 Energy per move for every 2 points. Health and Intelligence points each add a turn before adulthood. The prep screen shows each stat's rule and your build's total, both read from the engine (`upkeepOf` in `run.ts`).

**Build** — A mix of raised and lowered stats and chosen mutations. Examples from playtests: the sprinter (Mobility), the brute (Strength, low Intelligence), the thinker (Intelligence and Senses).

**Stat bar** — How a stat is shown on the prep screen: a row of segments, one per value from 1 to the species cap. The **notch** (a yellow mark after a segment) is the starting value, and upkeep begins above it. Filled segments above the notch are green (Gene Points spent). Emptied segments below it are amber and hatched (Gene Points refunded). Segments past what your Gene Points left can reach are dim and dashed (**locked**); tapping one does nothing. Tap any segment to set the stat to that value, so one tap can spend or refund several points; the Gene Points counter updates at once. The minus and plus buttons at the ends make single steps. Each bar is also a slider: Left and Down arrows lower, Right and Up raise, Home goes to 1, End to the highest value you can afford. Presets move the bars.

**Build presets** — Optional chips on the prep screen (Balanced, Brute, Sprinter, Thinker) that set the stats in one tap. Each lowers a stat or two for a refund, then spends your Gene Points on its favourite stats up to their caps. You can still adjust afterwards.

**Birth quirk** — On any life after your first, a 12% chance that one random stat shifts by 1 for that life only (60% chance it goes up). Not to be confused with [mutations](#mutations), the traits you pick on the prep screen. Not yet shown to the player. Called `birthQuirk` in the code from 2.2.0 (it was `mutation` before; old saved lives load either way).

---

## Needs meters

All run from 0 to 100. Health and Energy are better when high; Hunger is better when low.

**Health (HP)** — Hit points. Maximum comes from the Health stat. At 0 you die. Lost to predator hits, cold, sickness and starvation. Regained by resting and, when well fed, slowly each few turns.

**Hunger** — How hungry you are. Rises every turn, falls when you eat. At 100 you starve: −2 Health per turn. The bar fills red as you get hungrier, and a Hunger chip is green when it drops. The engine still stores this as `satiety` (100 − Hunger), so saves and the sim are unchanged.

**Energy** — Effort budget. Falls with actions, rises with rest. Below certain thresholds some actions are disabled ("Needs 15 Energy"). At 0 you can only rest.

**Safety** — How calm your surroundings are. Starts at 90 (85 for wolves), falls 16 per threatening predator at your location, rises 4 per point of cover (not for wolves). A live threat drops it to at most 35. Low Safety makes threat events more likely.

**Meter warning** — What the [Status button](#the-play-screen) shows when a meter needs attention. Each has a warning level (amber) and a critical level (red). When several apply, critical ones come first, then Health, Hunger, Energy and Safety in that order. The rules live in `alerts.ts` in the engine, and the Meter low tip uses the same numbers.

| Warning | Meter | Warning at | Critical at | What it asks of you |
|---|---|---|---|---|
| **Hurt** | Health | a third of its maximum or less | a fifth or less | Rest to recover, and avoid fights |
| **Hungry** | Hunger | above 70 | above 85 | Eat soon, or move somewhere with more food |
| **Tired** | Energy | below 25 | below 10 | Rest before you need to run |
| **Exposed** | Safety | below 30 | below 15 | Find cover, or move somewhere calmer |

**Forage cost** — Energy spent foraging depends on the local food stock: 4 when rich, 5, 7, up to 9 when nearly empty.

---

## Rolls and threats

**Contested roll** — The one rule for every clash. Chance = 50% + 8 points per point of difference between your stat and theirs, clamped to 5%–95%. Roll 1–100; at or below the chance, you win. Cover, mutation bonuses and rank progress add small modifiers.

**Odds readout** — Showing the percentage on risky actions. A perk at account level 2; before that only the stat matchup is shown. The turn report never shows odds.

**Threat responses** — What you can do when a threat appears:
- **Hide** (Senses vs the predator's Senses, +½ cover): freeze and hope it passes.
- **Bolt** (Mobility vs its Mobility, +½ cover): run. The big Energy spend.
- **Stand and fight** (Strength + rank progress/3 vs its Strength): deer and wolf only.
- **Call a warning** (Senses): deer only. Success sends the herd away and raises your rank progress.
- **Keep eating (risky)** (Senses vs its Senses + 2): gamble for a meal.
- **Back down**: wolf only. Safe, but costs a little rank progress.

**Warned** — A threat you caught early because of the Keen Nose mutation. Gives a bonus on hide, warn and risky rolls.

**Hit** — A failed response. The predator strikes for its damage in Health. Hawk and fox 4, wolf pack 6, pack-mate 3.

---

## Birth

**Birth roll** — The random circumstances you spawn into: birthplace, season, litter and neighbours. Shown on the **Birth luck** screen before you begin, as three labelled rows (a one-line legend appears on your first life; tap a row label for more):
- **Season**: when in the year you begin. The later the season, the sooner winter arrives.
- **Start**: how well set up you are. Strong, ordinary or weak (the litter roll).
- **Place**: where you begin, plus how many predators live nearby (the birthplace and neighbours rolls).

**Birth luck** — The title of the birth screen and a summary badge for the birth roll: **lucky**, **average** or **unlucky**. Each roll part scores +1, 0 or −1. Net +2 or more is lucky, −2 or less is unlucky.

| Part | +1 | −1 |
|---|---|---|
| Birthplace | Clover Field | Windy Ridge |
| Season | Spring start | Late autumn start |
| Litter | Strong | Weak |
| Neighbours | Quiet patch | Predator at the edge of its range |

**Litter** — Strong, ordinary or weak (22% / 58% / 20%). Strong: +1 max HP, starts 10 less hungry, and a higher starting rank. Weak: −1 max HP, starts 15 hungrier.

**Neighbours** — Quiet removes predators from your birth location. Predator adds one there.

**Reroll** — Discard a bad birth and roll again, once per life. Unlocked as the **Second Chance** perk at account level 3.

---

## Mutations

**Mutation** — A passive ability carried into a life, tied to one stat, always with a price. Three are shared by every species, and from 2.2.0 each species also has one [signature mutation](#mutations). Slots: one, or two from account level 4 (the **Second Mutation Slot** perk). When every slot is filled, the unpicked mutations grey out with "Slots full. Unpick one to swap." (Called heirloom traits before v0.5.0.)

| Trait | Stat | Benefit | Price |
|---|---|---|---|
| **Zigzag** | Mobility | +1 on flee rolls | Fleeing costs 4 extra Energy |
| **Keen Nose** | Senses | Catch threats early: +1 on hide, warn and risky rolls; widens your view | +1 Energy drain every turn |
| **Thick Coat** | Health | Ignore winter cold and the ridge wind | +1 Hunger in summer |

**Signature mutation** (2.2.0) — One mutation per species, carried only by that species. It opens on your second life as the species, whether the first was a win or a death, and stays open for good. Lives played before 2.2.0 count: a species with any mastery counts as played once. It uses the same slots as the shared three. On the Mutations tab it is listed first: before it opens, a locked card shows its name, what it does and "Opens on your second life as a mouse"; after, it is pickable with a "Mouse only" badge. The first life as a species ends with a "New: Burrow Dash. Ready from your next life as a mouse." card, and the species screen shows "Signature: Burrow Dash" once open. The test copies' "open all species" switch opens every signature too. The two hidden species have signatures of their own, kept out of player-facing text until found (see `TRAITS` in `src/engine/data.ts`).

| Species | Signature | Stat | Benefit | Price | Tier II | Tier II after |
|---|---|---|---|---|---|---|
| Field Mouse | **Burrow Dash** | Mobility | When Bolt for cover works, you drop into a burrow: no hunter finds you next turn | Bolt for cover costs 2 more Energy | +1 on Bolt for cover | 8 dashes that worked |
| Deer | **Sentinel** | Senses | A warning that works keeps every herd-mate safe and gives +2 rank progress, not +1 | Grazing gives 2 less Food | +1 on Call a warning | 8 warnings that worked |
| Hare | **Scattered Young** | Senses | Leverets hide apart: hunters find them a quarter less often | Each feed costs 2 more Energy | Feeds cost no extra Energy | 12 feeds |
| Moose | **Broad Antlers** | Strength | +1 Strength in the autumn rut and when you Stand and kick a wolf | Travel into Birch Edge or Deep Pines costs 3 more Energy | A lost rut clash costs 2 Health, not 3 | 6 rut clashes |
| Wolf | **Rally Howl** | Intelligence | The pack answers your howl 3 times in 4, and a pack-mate joins your next pack hunt for +2 | That pack-mate eats first: the hunt it joins gives 4 less Food | You recover from a lost rank challenge a turn sooner | 12 howls answered |
| Tiger | **Ghost Stripes** | Senses | +2 on Stalk deer from cover and Ambush at the water where cover is 3 or more | -1 on every hunt where cover is 1 | A missed stalk or ambush costs half the Energy | 10 stalks and ambushes |
| Hawk | **Razor Talons** | Strength | +2 on Lock talons in the air against a rival hawk, +1 on Turn on them against crows | Heavy talons: -1 when you take to the air or break away | A lost talon clash costs 1 less Health | 6 talon clashes |

**Tier I / Tier II (Awakened)** — A mutation starts at Tier I. After it has helped enough times (counted across all your lives), it awakens to Tier II and gets stronger: Zigzag +2 on flee, Keen Nose +2 on first response, Thick Coat +1 maximum Health. The shared three need 10 uses; each signature has its own count, from 4 to 15, because some moments are rare. The prep screen shows the tier badge, "Tier II after 10 …" with the thing that counts, and a progress bar. Tier II shows no bar. Announced on the debrief.

**Use** — A moment where the mutation actually mattered. Counts toward awakening. Zigzag counts **flees**, Keen Nose counts **early warnings**, Thick Coat counts **cold blasts shrugged off**.

---

## Account progression

One account holds everything. It has no combat stats of its own, so every species still plays differently.

**Account XP and level** — XP is earned from every run and sets your account level. Thresholds for levels 2 to 10: 50, 130, 250, 450, 750, 1150, 1650, 2250, 3000, then +900 per level.

**XP formula** — (time survived + goal progress + goal bonus + new discoveries) × ending bonus × difficulty bonus, rounded. These are the rows on the debrief.
- **Time survived**: 8 points per season lived, which is 4 points for every 3 turns (a season has been 6 turns since 1.8.0; the points were kept at the old rate so a life earns the same XP for the same share of a year). The row names the turns lived, for example "Time survived (30 turns)" worth 40.
- **Goal progress**: up to 40 points for progress toward the species goal. Partial credit counts.
- **Goal bonus**: up to 30 points on a win, more the sooner you win.
- **New discoveries**: 10 per new codex entry or new mastery level.
- **Ending bonus**: win ×2, old age ×1.2, death ×1.
- **Difficulty bonus**: mouse ×1.5, deer ×1.0, wolf ×2.0.

**Perk** — A permanent account bonus from a level. They widen options rather than add raw power.

| Level | Perk | Effect |
|---|---|---|
| 2 | Odds Readout | Hit chances shown on risky actions |
| 3 | Second Chance | Reroll a bad birth once per life |
| 4 | Second Mutation Slot | Carry two mutations |
| 5 | Wider View | View of the world starts one tier wider |
| 7 | Far Sight | View gets another tier wider |

**Gene Points (GP)** — A per-species currency spent on the birth screen to raise stats above baseline, up to the cap. One point raises one stat by one. Lowering a stat below baseline refunds a point. Earned per life as that species: 2, plus 3 more for a win. Unspent points are kept. Every species starts with 3; wolf's 3 arrive when it unlocks.

**Mastery** — Per-species experience from living as that species: 1 per turn lived, +15 on a win. Levels at 30, 80 and 160. Each new level counts as a discovery for XP and adds a point of visibility. On the debrief, a level-up fills the bar for the level just finished and says "Level 1 reached. 0 of 50 toward level 2." The account level bar does the same (1.14.1).

**Lives** — Total runs across all species. Birth quirks only start after your first.

**Wins** — Per-species win count. A deer win unlocks wolf.

---

## Codex and unlocks

**Codex** — Your library of what you have learned about each animal: mouse, deer, wolf, hawk, fox. Notes appear as familiarity grows (at 1, 25, 50 and 75). Hawk and fox are listed but not yet playable.

**Familiarity** — A 0–100 meter per codex entry. Fills through experience:

| Experience | Familiarity |
|---|---|
| Killed by it | +2 (the least) |
| Spotted it, or heard it | +4 |
| Watched it hunt | +8 |
| Escaped it | +15 |
| Beat it in a fight, or ate it | +20 |

A single life can add at most 40 to any one meter, so one lucky run cannot unlock a species.

**Codex entry** — A codex animal's first appearance in your codex. A new entry earns a 10-point discovery bonus.

**Unlock** — Opening a new species. Mouse and deer are open from the start. Hare: win a run as a mouse. Moose: reach Deer mastery level 2 (80 mastery). Wolf: its familiarity reaches 100, or win a run as a deer. Tiger: win a run as a wolf (1.12.0). Hawk: its familiarity reaches 100 (1.18.0); a save already at 100 gets it on load. Saves from before 1.12 that already met an unlock get the species on load.

**Species groups** (1.12.0) — The species screen groups species as **wild animals** (mouse, deer, hare, moose), **predators** (wolf, tiger, hawk) and **hidden species** (mayfly, dormouse). Stored as `group` on each species.

**Hidden species** — A species with no menu entry that simply appears when earned. Two so far: the **mayfly**, found by dying before adulthood in three separate lives, as any species, and the **dormouse** (1.11.0), found by eating far past full (10 or more Food over 100) at three meals in one life. Revealed and announced, and since 1.12.0 playable from then on, with their own Gene Points.

---

## Visibility tiers

**Visibility tier** — How much of the hidden world you can see from where you stand, 0 to 3. Shown as "Sight: tier N of 3" in the Map sheet; tap it for what your tier shows.

| Tier | You can see |
|---|---|
| 0 | Only your own location |
| 1 | Danger markers on neighbouring places (calm, wary, dangerous) |
| 2 | Food level on neighbouring places (scant, thin, fair, rich). Wolves also see how much deer there is |
| 3 | Which predators are on neighbouring places |

**How you earn tiers** — Visibility points add up, then cap at 3. One point each for: account level 5, account level 7, each mastery level reached for that species (3 available), Senses of 8 or more, carrying the Keen Nose mutation, and average codex familiarity of 40 or more.

---

## Species goals

Each species has a one-sentence win condition.

**Field Mouse** — Raise two litters to weaning. Small prey, 32 turns, two turns a day.
- **Litter / nest**: Breeding needs an adult, cover 2 or more, Food 35 or more and Energy 15 or more. No mate has to be found first: the action works in any place with cover, and a calling mate only adds a pup. A nest holds 1 to 5 **pups** and takes 3 turns of nursing to wean. Since 1.10 the game teaches the cover rule in the goal, in a tip and on the button when the mouse grows up, in the travel list and with nest marks on the map. Leaving abandons the nest; predator hits and hunger kill pups.
- **Mate call**: An event that makes breeding easier and adds a pup.

**Deer** — Rise from herd-mate to leader, then lead the herd to the winter range intact. Herd prey, 40 turns.
- **Herd**: Starts at 8. Falls through wolf attacks, winter cold, hunger. Win needs at least 6 left.
- **Rank**: Your rank in the herd, 1 = leader. Start at 4, or 3 with a strong litter. Leaders and trusted ranks (1 to 3) keep more of the herd alive.
- **Rank progress**: How much the herd trusts you. Rises when you warn successfully, follow or lead the herd toward the Glen, and just by being an adult in a healthy herd. Falls on a failed challenge. Gates each rank-up and adds up to +2 to the roll. (Stored as `standing` in the engine; wolves use it too.)
- **Challenge for rank**: Contest the next rank up. Intelligence + Senses (averaged) against that rank's wit: 4 for rank 3, 5 for rank 2 and 6 for rank 1, the lead doe (7 before 2.1.0). A failed challenge costs rank progress and a two-turn **cooldown** ("Recovering"). (The action id is still `vie`.)
- **Lead / Follow**: Move toward the Glen. Since 2.1.0 only the leader (rank 1) leads: the herd follows closely (**cohesion** halves herd losses that turn) and rank progress grows by 0.5. Every other rank follows at the herd's own pace for 0.25 rank progress a step (ranks 1 to 3 led before 2.1.0). **Settle the herd** at the Glen is the leader's too. Since 2.1.0, when you can see danger on the next step, or the wind or a stir told you of it this turn or the last, the button flips to a warning: go on, or go round by a safe neighbouring place (**lead them round** as leader, **warn them and go round** below), which builds rank progress like leading does.
- **The Glen**: Sheltered Glen, the winter range. Win by being there as the leader, in winter, age 8 or more, with 6 or more herd-mates.

**Wolf** — Become pack alpha. Pack predator, 40 turns.
- **Pack rank**: Out of 6, 1 = alpha. Start at 5, or 4 with a strong litter.
- **Challenge**: Fight the next rank up on Strength. A loss costs 3 Health, rank progress and a two-turn cooldown.
- **Pack-mate (rival)**: A threat event where a pack-mate tests you. Beating it raises your rank progress.
- **Howl**: A bonding action, small chance of a rank progress gain.
- **Hunt**: Deer are a big meal (Hunger −45) and raise rank progress. Small prey is a snack. **Fresh tracks** give a one-time hunt bonus.

**Hare** (1.12.0) — Raise one litter of leverets and live a full year (24 turns). Fast prey, 32 turns.
- **Leverets**: Hares have their young anywhere, open ground included (Food 50, Energy 15). 2 to 5 leverets, weaned by feeding them 4 times at the place they were born. Travelling does not abandon them, but a hawk or fox at their place may find one each turn.
- **Form**: Lying flat in your form is the hare's hide: +2 in winter (white coat on snow), -1 in spring.

**Moose** (1.12.0) — Win the autumn rut. Big browser, 34 turns.
- **Rut**: Only in autumn, as an adult. Strength against a rival bull: 9 for the first, 11 for the second. Two wins in one autumn win the life. A loss costs 3 Health and a two-turn cooldown. The count (stored in `standing`) resets when autumn ends.
- **Stand and kick**: Strength against a wolf pack's Strength − 2, plus 1 for every wolf at the place.
- **Swim the river**: At a river place, during a threat: Stamina + 2 against the hunter's Mobility.
- **Bulk**: Each move costs 2 more Energy. Forage finds more (13 base) and strips a place faster.

**Tiger** (1.12.0) — Mark a territory, then raise cubs in it. Lone predator, 34 turns.
- **Mark this place**: Adds the place to your **territory** (up to 3), for 6 Energy.
- **Den**: Needs 3 marked places and you in one of them, Food 50 and Energy 20. 1 to 4 cubs, fed 3 times at the den; each feed costs 8 Food and 3 Energy.
- **Stalk deer**: (Senses + Strength) / 2, plus half the cover, plus fresh tracks, against 7. A catch is Food +50.
- **Rival tiger**: A threat that comes only once you hold territory. Give way and you lose a marked place.

**Hawk** (1.18.0) — The first animal that flies. Nest high in spring or summer and feed your chicks until they fledge. Predator, 30 turns.
- **Fly**: The hawk's Travel. One move reaches any place within 2 paths: 5 Energy next door, 8 for two paths, plus the usual weather cost. The map and the Fly list show places two paths off.
- **Dive on small prey**: The hawk's Hunt small prey. (Senses + Mobility) / 2, +1 on open ground (cover 2 or less), −1 in thick cover (4), +1 after soaring, against 4 (5 in winter). Food +20 (+34 when voles are booming), 6 Energy.
- **Stoop on a hare**: Only on open meadow or highland ground. (Mobility + Strength) / 2, +1 after soaring, against 7. Food +40, 12 Energy; a miss may cost 1 Health (hard landing).
- **Soar**: 3 Energy. Until the hawk does something else (stored as `aloft`): full sight, Safety +15, no ground hunter's event can be drawn, and the next dive or stoop gets +1.
- **Nest**: Find a mate and build a nest at a high place (forest or highlands) in spring or summer, grown, with Food 40 and Energy 20; building costs 10 Energy. 2 to 4 chicks. **Feed the chicks** 5 times at the nest (Food −6, Energy −3 each) until they fledge, which wins. **Feed the chicks until they fledge** plays the feeds left in one go.
- **Threats**: Fox in the Grass (a fox on the map; the hawk fears no other map hunter), **Rival hawk** and **Crows** (events, in the air). Escape is **Take to the air** (Mobility + 2 against the hunter). Rival hawks may raid an unattended nest.
- **Unlock**: Fill the Hawk entry in the codex, which grows when a mouse or hare spots, watches, hides from or escapes a hawk (a dormouse rarely meets one).

**Mayfly** (1.12.0, hidden) — Join the dusk swarm, find a mate and lay your eggs on the river. One day: 10 turns, born in spring or summer.
- **Time of day**: Morning, Afternoon, Dusk, Nightfall, shown in place of the season. A mayfly never eats (no Food drain, no forage). Rest gives 15 Energy, not 30.
- **Swarm**: From turn 6, at a river place: Mobility against 6. Success means a mate; then **Lay your eggs** at the river wins.
- **Swallow, Trout**: The mayfly's hunters, in the air and from the water.

**Dormouse** (1.12.0, hidden) — Fatten up, then hibernate under cover and wake in spring. 36 turns, born in spring or summer.
- **Fat**: Food eaten past 100 is stored as Fat, up to 100.
- **Hibernate**: Autumn or winter, as an adult, cover 3 or more, Fat 20 or more. Sleeps to the next spring at 5 Fat a turn. Fat runs out: death. Cover below 4: a 12% chance a fox digs you out.

---

## World

**Location** — A node in the world graph, not a free-roaming map. Eight exist: Open Meadow, Clover Field, Birch Edge, Deep Pines, Shallow Ford, Reed Bank, Windy Ridge, Sheltered Glen.

**Biome** — Meadow, forest, river or highlands. Sets which events can appear.

**Food** — Each location's current stock, regrowing by season and eaten down by grazers. Labelled scant, thin, fair or rich.

**Cover** — How hidden you are, from 1 (open) to 5 (dense). Helps hiding and bolting, raises Safety, and is needed for nesting. Hawks avoid dense cover.

**Harsh** — A location that hurts in winter: Windy Ridge. Costs Health unless you have the Thick Coat mutation.

**Sheltered** — A location safe from winter cold: Sheltered Glen.

**Predator** — Hawk, fox, wolf pack, pack-mate. Predators wander between locations toward prey and are what the danger markers show.

---

## Map, saves and the app (added in 1.0.0)

**Map graph** — The world as places (nodes) and paths (edges). Paths are listed once in `PATHS` in `data.ts` and every path runs both ways; each place's neighbours are derived from that list. A broken map fails at startup.

**Minimap** — The map drawn in the Surroundings panel (the Map sheet), with a small copy as the [corner map](#the-play-screen) on the scene. Your place has a yellow ring. Neighbouring places can be tapped to travel. A coloured ring is the danger next door (from sight tier 1), a snowflake marks harsh ground in winter, a star marks the deer's goal (the Sheltered Glen).

**Fog** — A place shown as a grey dot with a question mark. A place is known if you stand in it, it is next door, you have visited it this life, it is your goal, or your sight reaches it (tier 2: two paths away; tier 3: everywhere).

**How to play** — The in-game guide: a short version of this glossary. Opened from the menu, the Play screen, and the ? on a tip.

**Save** — Your account, kept on the device. It carries a schema version and is repaired when loaded. Storage key names never change between builds.

**Backup** — A second copy of the account, refreshed at the end of each life. Used if the main save cannot be read.

**Save code** — Your account as one line of text starting with `SPECIES1.`, copied from Settings. Loading one replaces the progress on that device. It does not include a life in progress.

**Play log** — A detailed turn-by-turn record of each of the last 5 lives (choices, greyed-out actions and why, dice rolls and odds, meters, events, predators, the ending), kept on the device. Sent only when the player presses Send log on the feedback screen (added in 1.9.0). From 1.9.1 Send log uploads it to the game's server, which answers with a reference code (like K7Q-4MX) and deletes the log after 90 days; Share log and Copy log are the other ways. From 1.11.0 the log has a plain **story** (what the player saw) and a **sealed detail** (rolls, odds, event ids, actions on offer, hunter positions, buttons tapped), encrypted on the device with the server's public key so only the `/logs` reader can open it.

**Youth deaths** — A count on the account of lives that ended in death before adulthood, as any species. Three reveal the mayfly.

**Action grid** — The action buttons shown two across (the default). Settings has "Actions as a single list" to go back to one column.

**One-screen Play** (added in 1.2.0, redesigned in 1.3.0) — The Play screen fills the phone screen and the page does not scroll. From top to bottom: the top bar (Menu, place, season and turn, goal counter, Status button, ?), the pixel scene with the scene bars and corner map, the event, and the Actions panel. Everything else opens in a [sheet](#the-play-screen), and only a sheet's contents scroll.

**Log tab / Map tab** (1.2.0 only) — Two tabs that shared the space between the meters and the actions. Replaced in 1.3.0 by the Turn log and Map [sheets](#the-play-screen); the danger dot moved to the corner map.

**Stats tab / Mutations tab** — The two halves of the prep screen. Back and Be born stay at the bottom of both.

**Pixel scene** (added in 1.1.0) — The drawn picture in the Environment panel: a 160 by 64 pixel canvas scaled up with hard edges. It shows your animal, up to four of your herd or pack, the mouse's nest, and the current threat, over a backdrop chosen by biome and season. It idles on a slow two-step bob, which stops when the tab is hidden or reduced motion is on.

**Name tag** — The small label just above an animal in the pixel scene: "You" over yours, the threat's name in red over the hunter. A flying hunter's tag hangs just below it, as there is no room above.

**Classic view** — A Settings switch that shows the original emoji scene instead of the pixel scene. Used automatically where the browser cannot draw a canvas.

**Sprite grid** — How placeholder art is stored: 16 rows of 16 characters, each character a colour from the shared palette, `.` for transparent. All sprites face right; threats are mirrored when drawn.

**Install / offline** — The game can be added to a phone's home screen and runs without a connection after the first visit.

---

## Planned terms

None of these are in the engine yet.

**Keystone species** — Rare late additions such as owls, elephants and dolphins, each unlocking a biome of its own. Not in the current build or the codex.

**Listed / Clued / Hidden unlocks** — Three styles of unlock. Listed shows the requirement, clued gives a riddle, hidden has no menu entry. Only listed (wolf) and hidden (mayfly, dormouse) exist.

**Tier III (Mastered)** — A trait upgrade after a special feat, turning it into a named variant, for example Zigzag into Phantom Weave.

**Random world events** — Storms, floods, wildfires, droughts and quakes that reshape locations for a while.

**Pressure levels** — Harder world variants that open after a species is won, with larger payouts.

**Wider trait pool** — Fifteen more traits in the design doc (Sprinter, Iron Jaw, Second Wind, Trickster and others).

**More species** — Salmon, fox, hawk and a playable mayfly (in 1.0.0 the mayfly can be found but not played). Fox unlocks by winning as a mouse.

---

## Where the design doc and code differ

The design doc has not yet caught up with these shipped decisions. Worth reconciling when the doc is next updated.

- **Mutations (heirloom traits in the doc) are earned in the doc, free in the build.** The doc has wins and feats awarding a trait. Right now all three are available from the start, limited only by slot count.
- **Visibility inputs.** The doc ties tier 1 to Senses 4 and basic codex entries. The build uses the point system under [Visibility tiers](#visibility-tiers).
- **Stat range.** The doc says every stat runs 1 to 10. Caps are per species (mouse Strength 3, wolf Strength 10).
- **Rank and rank progress.** Deer leadership ranks, rank progress, challenging for rank, cohesion and the stat floor with Gene Point refunds are shipped but not in the doc.
- **Player-facing renames in v0.5.0.** Heirloom to Mutation, Satiety to Hunger (shown inverted), Standing and Place to Rank, Vie for place to Challenge for rank, Start Play to Begin, Begin life to Into the wild, See the debrief to Your legacy, "Your birth" to Birth luck. The doc still uses the old words.
- **Old-age lineage bonus.** The doc mentions a small lineage bonus on old age. Not built; old age only gets ×1.2 XP.
