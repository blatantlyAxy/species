# Changelog

## 2.11.4: no crash screen for a resize notice (Jan 2, hotfix)

His crash report from live on iPhone: "ResizeObserver loop completed with undelivered notifications."

- **No crash screen for it.** That line is a browser warning, not a fault, and the game kept running under the crash screen. The crash screen now lets it pass; real errors still show it.
- **The cause is gone too.** The parts that fit themselves to the screen (the map, the practice, the scenes, the scroll watch, the tour) now resize on the next frame, so they never set the warning off.

## 2.11.3: achievements fixes from his test play (Jan 2, dev copy)

His words: "Button texts are not centered on the achievements screen.", "hide the guide text for General achievements and replace with ???", "I hadn't seen Shallow Ford and got the Top tier view anyway", "Hawks shouldn't be able to unlock wet feet" and "This is what I meant by Deepest place in deep pines"

- **Button text centred.** A button with only a label now centres it in its frame, on the achievements screen, Field notes and everywhere else in the game.
- **General achievements are a secret** until earned: they show ??? where the how-to goes.
- **Top tier view** needs every place really seen: a place counts once the hawk comes within six steps of its heart, not when it clips the edge of it.
- **Wet feet** is for animals that wade, hop the stones or swim. A hawk or a mayfly flying over the river doesn't earn it.
- **Into the thick of it** is the clearing ringed by trees from his screenshot: eat inside it to earn it.

## 2.11.2: new badges drawn in SpriteCook (Jan 2, dev copy)

His words: "Use the credits to draw the achievement art."

- **13 badges redrawn.** The 13 badges added for his sheet (Exclusivity, Shiver me whiskers, Date night, Happy and Hare-y, Karma, Ratatouille, A cat's mind, Tourist, Nobody in the dorm!, Journalist, Thirst trap, Into the thick of it, Academic) are now drawn in SpriteCook, in the same gold coin and grey locked look as the other 15.

## 2.11.1: his four achievement picks (Jan 2, dev copy)

His words: "Yes I meant swimming across the river.", "Make nobody in the dorm 2 nights not 5", "Date night is by Old Pine" and "Change the spelling"

- **Sail ahoy! is a swim.** A moose can now swim the river anywhere below the Falls, and swimming across it earns Sail ahoy! The other animals still cross at the ford.
- **Nobody in the dorm!** takes two nights in a row without a step, each from dusk to dawn.
- **Date night** now says the Old Pine, the tree's name in the game.
- **Ratatouille** is spelled as the film spells it.

## 2.11.0: achievements (Jan 2, dev copy)

His sheet: 28 achievements, by animal and general, with his names and conditions.

- **Achievements screen.** The title screen has Achievements beside Field notes. Each one shows its badge, its name and what to do, grouped by animal as on his sheet, with the day it was earned. Earned badges are gold; the rest are grey.
- **Earned as you play.** When you earn one, a small card with its badge shows on the map for a few seconds. What you earn stays on this phone across lives. Lives you lived as each animal before today count toward The Veteran.
- **Badges.** 15 come from the set drawn on Dec 28, and 13 new ones are drawn for this list.

## 2.10.19: no box around the practice's food (Jan 2, dev copy)

His pick: "Drop the box"

- **The practice's food has no yellow box.** Only its little twinkle shows, as on the map, and the tip now reads "There is food by the pond. Walk onto it, and a button shows what you can do there."

## 2.10.18: courting and rivals on the map (Jan 2, dev and test copies)

His note: "Tiger's courting doesn't have any animation."

- **Courting and rivals play out on the map.** When you court or mate (the tiger, hare, dormouse, wolf, mouse and hawk), your mate walks up, or the one beside you turns to you, and hearts rise between you. When you spar, clash in the rut or challenge for rank (deer and moose), a rival walks in, you butt heads with a flash, and it walks off. The moose's call keeps its own scene, and the mayfly keeps its dusk swarm.

## 2.10.17: no curious find in the practice, and the right animal in a danger (Jan 2, dev and test copies)

His words: "on tutorial, the gnawed cone find dialogue never goes away.", "let's move curious finds out of the tutorial actually." and "a wolf came upto me and the prompt said a rival hawk."

- **Only two buttons when a life ends.** Live again and Back to home; Live as another animal is gone from that screen.
- **Rounder buttons.** Every button's corners now step in three pixels, so they read round and stay pixel art. The animal picker's rows match, and a danger choice's red rim follows the rounded corners.
- **The river crossing.** The ford's own stones are back, now on every tile so there are no gaps. Your animal hops from stone to stone, with its legs still, instead of walking through the water, and the ford's line is back to "Stones under the water. You can cross here."
- **The animal you see is the one the danger names.** A rival hawk now swoops in as a hawk, not a wolf. A swallow and a trout come as themselves for the mayfly too; all three had been drawn as a wolf.

- **The practice has no curious find now.** The gnawed pine cone and its step are gone from the practice clearing, so the practice is six steps. Curious finds are met in real lives, where their card shows and then goes away on its own.

## 2.10.16: a stag opens the game (Jan 2, dev copy)

His idea: "A deer trots from far left of the Taiga and greets the user once it's very close to the screen. And then quietly walks away to the far right."

- **The new opening.** The game now opens on the Taiga valley from the title screen. A stag trots in small from the far meadow on the left, facing you, splashes across the river and grows as it nears. Close up, it stops, bows to you and looks up, and the Mayfly wordmark rises in the sky. Then it turns and walks away from you, seen from behind, fording back and going off into the distance on the right, and the opening fades into the title screen. About five and a half seconds, with the stag coming in at an easy trot (his note: "maybe slow it a little as it comes in"); a tap skips it, and with reduced motion it shows the stag close up for a moment.
- **A new stag for it (SpriteCook)**, facing you as it comes in and bows, and seen from behind as it leaves (his note on the first try: "We want a front view while coming in and back view while going away"). Close up it is drawn pixel for pixel at the valley's own size, so it is never coarser than the ground it stands on. Far away it is the same stag made smaller on the same grid.
- The old deer and wolf face-off on the spring meadow is gone. The still picture the page shows before the game loads is now the empty valley, so the opening starts without a jump.

## 2.10.15: the mouse's practice comes first, and clean key chips (Jan 2, dev and test copies)

His words: "the space looks doubled", and "On the very first click of play, just play the tutorial first with the mouse without the species selector. Then and only then open up the species selection screen."

- **Practice first, as the mouse.** A new account's very first Play goes straight into the practice clearing as the mouse, with no animal picker before it. Finishing or skipping the practice opens the picker. It still plays only once per account, and never on an old save.

- **Key chips read cleanly.** On a computer, the small key chips on buttons ("Space" on Live again, "Esc", "M", the danger choices' numbers) were picking up the button's drop shadow, so their letters looked doubled. They're flat now, with a little more room beside the button's words.

## 2.10.14: open every animal on the test copy (Jan 2, dev and test copies)

His ask: "move 2.10.3 to test. I need to unlock all species to check." (read as 2.10.13, the newest dev build)

- **Test copy only: open all species.** The dev and test copies' title screens have the test button back: one tap opens all nine animals, the mayfly and the dormouse included, so each can be picked in free roam. It shows only while something is still locked, and never on the live game.

## 2.10.13: the practice stays done; the hawk and the mayfly beat their wings (Jan 1, dev copy)

His play on 2.10.12: "it looks good now and Hawk and Mayfly movement were nice. but two issues - Hawk life: tutorial played again, with hawk. Shouldn't happen. - Hawk and mayfly both lack the sprite movement while actually moving.. nothing like flapping of the wings or soaring is present"

- **The practice shows once, before an account's very first life, and never again.** His dev account had left the dormouse practice with Back on 2.10.11, which did not count as seen then, and had under two lives, so the hawk got it again. Now only an account with no lives at all is offered it, and finishing, skipping or leaving it marks it seen. Checked on an old save for all nine animals: none shows it.
- **Wings that move.** The hawk beats its wings up, level and down as it flies, with its feet tucked in, and while it hovers in place it glides on level wings with two slow beats every few seconds. The mayfly's wings flick up and back, fast as it flies and slowly as it hovers. The wings keep beating between one step and the next while you hold the stick.
- **The mayfly flies over animals**, as the hawk does, instead of bumping into them.

## 2.10.12: the hex board is gone; the hawk and the mayfly fly in free roam (Jan 1, dev copy)

His iPhone play on 2.10.11: "In the latest build mayfly is playing on the hex board. Moose and other animals are on free roam." "And so does hawk." Then: "Starting dormouse on dev build started tutorial again. That wasn't smooth either, but after a while it switched to a very buggy hex board. Can we just take out the hex from everywhere?"

- **No hex board anywhere.** Every animal now lives in free roam. Picking the hawk or the mayfly no longer opens the board; Continue on the title carries on only the free-roam life kept on the phone (an old board life kept from earlier builds is left alone and never opens); the board's own screens can't open in free roam by any way; and the board's test page is only in the board's own test.
- **The mayfly flies.** Its whole life is one day on the map, about four minutes long. It comes up out of the river at first light, flies over the water as well as the ground (not through trees), waits for dusk while swallows skim and trout rise, joins the swarm dancing over the river (you see it), finds a mate and lays its eggs on the water before night ends its day. It never eats, drinks or sleeps.
- **The hawk flies.** It goes anywhere on the map, over trees, rocks, the river and other animals, drawn above everything with its shadow on the ground. It hunts voles and hares, and takes a kill when one is left. In spring or summer it flies up to the woods or the ridge to nest; the female feeds her chicks in the nest until they fledge, and the male hunts and brings each catch home. A fox can jump it when it sleeps out in the open, and rival hawks and crows come for it.
- **The practice doesn't come back.** Leaving the practice with Back now counts as seen, as finishing or skipping it does, and an account that has lived two or more lives never gets it.
- **Back to home keeps the life**, even right after it starts, so Continue is always there for it.

## 2.10.11: fixes from his iPhone screenshots (Dec 31, dev copy)

Two screenshots from his iPhone, "Issues", and his note: "a fox and a hare being in close proximity and not reacting to each other."

- **Animals answer each other.** The animals passing by now react to one another by the same food chain they use for you: a hunter goes after what it could catch (a fox after a hare, a wolf after a deer), keeps it up for a few steps, then gives up and rests; prey bolts round trees and out of corners; a small animal steps out of a big one's way. When it happens near you, the news says so: "A fox goes after a hare, and the hare bolts."
- **Nothing covers the season clock.** A note card and the banner for what is happening (ripe food, rain, a hawk) now share one stack, the banner lowest, so they sit one above the other and never on top of each other. When you are low on the screen the stack moves up, beside the map and season clock instead of over them; the birth card at a life's start keeps clear of them too.
- **The corner fades over animals.** When an animal (or you) walks under the map and season clock, they fade so you can see it.
- **Winter that reads.** The winter trees were thin white strokes with black edges, which broke into a black-and-white scribble on snow, and the tall grass was a white-and-green checkerboard. Winter oaks and birches now keep their full shape with snow on their crowns (the birch's snow a shade bluer, so its white trunk shows), bushes are dark evergreen under a cap of snow, tall grass is pale dry straw, and the dark twigs scattered on the snow are gone. The pines lost a few stray grey pixels at their edges in every season.
- **The moose's food looks like food.** Its twigs were drawn as a cross; they are now a willow sprig in leaf.
- **Animals keep out from behind trees and rocks.** The animals going about their day no longer stand on the tile right behind a tree or a rock, where they were half hidden.
- **A slimmer banner.** The banner for what is happening is smaller, and its words shorter: "Food has ripened nearby. Get there first."

## 2.10.10: his brother's second round, and landmarks (Dec 31, dev copy)

His brother, in Akshay's words: players phasing through other animals ("NPCs should not be phased through and should be reactive"), glitchy herd movement ("like the same animal teleporting"), stepping stones that feel "like walking through water", and predator warning buttons that need to "feel more button like and project a sense of emergency". And Akshay's ask: "add more landmarks like the waterfall for players to find."

- **Solid animals that answer you.** You can no longer walk through the animals passing by. Walk into one and it reacts by the food chain: one that would run from you or shy from you steps out of your way (or startles and runs), one that stands up to you holds its ground and faces you, and your own kind at their ground nudge you and make room. Those walking with you (a stag's hinds, a doe's herd, a wolf's mate, your young) never block you. Animals passing by no longer step onto each other either.
- **Herds and packs that move as animals.** Your own kind used to jump a whole tile with each of your steps, which read as one animal teleporting or copying you. Each now walks to its place at its own pace, keeps a little to its own side of the line and hangs back by its own amount, so no two move alike. Deer amble and spread out; wolves keep tight and quick; young trot at your heels.
- **Stepping stones.** Every step of the Shallow Ford now has a broad, flat stone right under your feet, with a wet rim and foam on the downstream side, so the crossing reads as a path of stones. Its line says so too.
- **Danger looks like danger.** When a hunter springs on you, its title flashes red and amber, and each choice is a raised button with a red rim and a bold label, dropping in one after another. While the attack plays out first, the buttons show in full colour, a little dimmer, never as grey boxes. The hawk's shadow and the rain's warning flash the same way. Reduce motion turns the flashing off.
- **Four new landmarks** to find, like the Falls: the Old Pine, the Great Boulder (up on the Windy Ridge), the Beaver Lodge (out in the river) and the Hollow Log. Each says a line when you reach it, adds a Field note under Places, and shows on the maps once found. The Old Pine, the Boulder and the Log are solid, like trees.

## 2.10.9: his brother's notes (Dec 30, dev copy)

- **Picking female or male.** The Female and Male buttons used to take the place of the animal you picked, so after tapping Deer it could feel like you were picking for the mouse above it. The picked animal now stays on top, with its picture, its name and "Female or male?", and its own two buttons under it (Doe and Stag for the deer, as before, with the symbols). Tapping the animal again closes it, and tapping another animal moves the choice there.
- **A calmer stick.** The stick moved the animal at a quarter of its push and turned at the slightest wobble. By default it now needs a bit more push to start walking, walks for longer before it speeds up to a trot, and holds its way until your thumb is clearly into the next one. Settings has a new Controls part with Stick sensitivity: Low, Normal (the new default) and High (how it felt before). It is kept on this phone, and the practice clearing uses it too.

## 2.10.8: the top of the phone, done properly (Dec 30, dev copy)

His iPhone play of 2.10.7: "Not good", and "Back button in Field notes is a scroll away, on a screen that needs no scroll".

- The real cause of pages sitting under the clock: one style rule gave every screen outside a life a flat 18px at the top, which overrode the phone's safe area. Screens now start below the clock and camera on every iPhone (Credits, Account, Settings, the species picker, Send feedback), so titles and Back buttons show whole. 2.10.7's dark strip stays only to cover what scrolls up under the clock.
- The strip 2.10.7 added at the bottom of the screen is gone; it cut into sheets and buttons. In the apps the TEST or DEV label now sits in the clock's strip, under the time, where it covers nothing.
- Field notes are as tall as what they hold, so "Back to home" (from the title) and "Back to the map" (in a life) show without scrolling. A long list of notes scrolls inside the sheet.
- Checked with Chrome set to an iPhone's real safe-area sizes (62 at the top, 34 at the bottom), not a stand-in.

## 2.10.7: less waiting, and fixes from his iPhone app play (Dec 30, dev copy)

His wife's play, in his words: "there isn't much to do, and there's a lot of wait." Then his pick from the list: "Let's build 2,3, and 4".

- **Growing up goes faster.** Until your animal is grown, a day passes about twice as fast, so the early days of eating and growing don't drag.
- **Things happen.** About every half minute, once you've taken a few steps, something comes up, never the same thing twice in a row and never at night or with a hunter near: a hawk's shadow sweeps in (small animals have a few seconds to get into tall grass or a bush; caught in the open, the fright costs 10 Energy), ripe food appears a few steps away for 15 seconds (Food +22, or a carcass's leftovers for hunters), or a rain shower (or snow in winter) comes over, and sheltering under a tree or in cover gives Energy back instead of taking it. A banner says what it is, with a bar for the time left.
- **Night finds.** At night two finds come out near you: fireflies, an owl, a moth or a bat. Walk up to one and it goes into Field notes, under a new Night page.
- **Eyes.** The stag and the moose had no eyes in any frame, and the male hawk's was too dark to see; all three now have one.
- **Logs.** Free-roam lives were never written to the life's log, so the feedback page said "No lives logged yet" whatever was played. Each free-roam life is now logged: every line the game showed, by day, with the meters at the start of the day, and how the life ended. As before, nothing leaves the phone unless the player sends it.
- **The top of the phone (iPhone app).** The page could scroll up under the clock and battery, and the feedback page's top bar stuck under them. The status bar's strip now has a band of the page's colour, sticky bars stop below it, and the page is set back in place when the keyboard closes. In the apps the TEST or DEV label sits in the strip above the home bar instead of over titles like Credits.
- **Buttons.** The pause menu's buttons line up (Back to home across both columns, each pair the same height). Once a life is over, the back button goes home instead of opening the pause menu with "Carry on". The back chevron is drawn on pixels, so it sits in the middle of its button. The feedback page's top button says "Back", so it no longer wraps to two lines. The birth luck card no longer shows over the pause menu, the map or the goal sheet.

## 2.10.6: notes from his iPhone play of 2.10.5 (Dec 30, dev copy)

- Practice clearing: the step's tip steps back (fades out) while a find's card, the fox, sleep or the goal sheet is up, and fades out once its own action is done, then the next tip fades in. A tip whose action the player has already done never comes up (a find picked up while walking skips the find tip; drinking before the drink step skips that one), so eating and drinking work from the first step. When the fox comes, a find's card goes, so only one card asks for attention at a time. The eating tip now says "The yellow markers show food".
- "Back to the title" is "Back to home" on every free-roam screen and back button.
- Your own kind no longer stand still where they live: they mill about their ground, a step now and then, never more than two tiles away. A stag's won hinds, a doe's herd and a paired wolf's mate still walk with you. Thirteen other animals now roam the valley each day (six before), one in each of the eight places and the rest anywhere.
- Pixel art, checked against his six rules: the map is drawn at a whole number of screen pixels to each art pixel (exactly 8 on his iPhone), the two little maps take each pixel's colour from what most of its block holds (no blended colours, no smoothing) and their rings are whole pixels, and the shadows under animals are cool and blue-violet rather than grey.
- The mouse keeps its eye open while it runs (the four run frames had lost it), and a moose walk frame no longer has a hoof floating under it.

## 2.10.5: two small things seen while recording the Reddit clips (Dec 29, dev copy)

- On a tall phone the practice clearing no longer leaves a plain dark strip under its trees: the woods carry on past the clearing's edge, above and below.
- Free roam no longer says "turns". The hinds' ground told a young stag "You need to mature, 5 turns away"; it now says days, as the rest of free roam does. The same goes for the words on a threat's choices ("3 more days of deep sleep", "keep watch for now"). The sweep also caught lines where "turn" is a verb and had been changed by mistake: "The jill turns and boxes you", "You turn on the crows", "turn aside" and "the last rival turns away" now read as written.

## 2.10.4: free roam you can see in PostHog (Dec 29, test copy)

His question, "Is the game fully observable?", and his rule: "build it observable". Free roam sent almost nothing past page views and a life's end. Now each life sends what happens in it, with the board game's event names where they fit, so one funnel covers both: the life's start (with its birth luck), each goal step, every hunter met and how it went (the choice and the outcome), first visits to places, curious finds and notes, young born, teaching the young, the home and marking ground, today's little goals, the buttons used, each new day, where players leave mid-life, what a life opened, how it ended and why, and what the player did on the end screen. The practice clearing sends each step reached and how the one before was left, a skip, an exit, and its end with how the fox went. Every event carries the stage (dev, test or live) and free roam's mode, and where the life stands (day, time, season, place, the four bars). Nothing personal: no animal names, nothing typed. ANALYTICS.md and the privacy page list it all.

Two fixes from the live play of 2.10.3: on the practice's "Day and night" step the card now sits under the map, so the sun clock it is about stays in view; and the title's question about a kept life names the animal ("Your hare is still alive") rather than "Your jill".

## 2.10.3: a practice clearing before your first free-roam life (Dec 29, test copy)

His note on 2.10.2's tour: "There are too many elements to focus on the tutorial. A sample of all elements would be nice. A controlled environment for the walkthrough." Then, on the mockups: "Build it". The six cards over the real valley are gone. Before an account's first free-roam life, new or from the board days, on whichever animal they pick, the player starts in a small, quiet clearing with one of each thing: a pond, a patch of tall grass, one food spot, one curious find (the mouse's gnawed cone, a real Field note), a bush and a slow fox that only plays. The screen's parts come in one step at a time:

1. **Walk:** only the stick.
2. **Eat:** the bars and the action button.
3. **Drink:** at the pond.
4. **Curious finds:** walk over it.
5. **Day and night:** the sun clock; a practice day goes by fast, and you sleep when it's dark.
6. **A hunter:** the fox comes; Hide works in the grass or by the bush, Run off costs energy.
7. **Your goal:** the goal box (your real goal) and the little map, of the clearing.
8. **You're ready:** "Start my life" begins the real life.

The first six move on by themselves when you do them. Every step has Next and "Skip practice"; it shows once per account, skipping counts, and Continue on a kept life never opens it.

His note, "The next text on the button is not center aligned": the practice card's buttons now centre their label on the button's light face, and every free-roam button that is only a label (Back to the map, Live again and the like) centres it too. Choices with a hint under them stay left-aligned rows.

## 2.10.2: a short tour on your first free-roam life (Dec 29, test copy)

His words: "build the tutorial", and "make it so every player who's playing free roam for the first time gets the fix." Every player's first free-roam life, new or from the board days, on whichever animal they pick, gets six small cards under the goal: walk, eat, drink, day and night, your goal, and hunters. The first three move on by themselves when you do them; every card has Next and "Skip the tour". It shows once per account, and Skip counts as seen.

## 2.10.1: unlocks hold in free roam, and the hawk and mayfly are back (Dec 29)

His note on live 2.10.0: "every species other than mayfly is unlocked by default now." Free roam's animal picker had every free-roam animal open from the first life, the dormouse included, and had no way to play the hawk or the mayfly. Now it follows the account's unlocks as 2.9.0 did:

- **A first life is a mouse**, as before; the deer opens after it.
- **The others open as they are earned**, each showing what opens it and how far along it is.
- **Hidden animals stay hidden** ("???") until found.
- **The hawk and the mayfly, once open, play on the board**, as they did in 2.9.0; Continue on the title carries on such a life.
- **A link with an animal in it** can't start a locked animal on live.

## 2.10.0: free roam on the live game (Dec 29)

His word: "Let's move it all to test. Do a small playtest with one species. Then if all good, let's ship." Free roam is now the game on live and in the store builds, as on test, and live builds with the same board as test. Since 2.9.0: birth luck back, who runs from whom, Credits and Send feedback, the one-screen title, Perks folded and field notes by species, the waiting days (teach the young, improve the home, mark your ground), the title's animals, and a find for every field note.

### a find for every field note, and marking the right ground (Dec 29)

His pick, "Different finds": every field note now comes from its own find in the world, with its own name and picture, so Field notes never lists "Shed antler" three times. Deer: shed antler, rubbed sapling, hoof prints, deer bed. Hawk: perch, wing marks, feather, pellet. Fox: dig marks, tracks, den, hidden food. Wolf: chewed stick, fur, tracks, scratch marks, old bone, raven feather, cracked bone, old ribs. Mouse: nest, seed store, hole, gnawed cone. Each note's fact is about the thing found; notes already kept stay kept. A find whose note you hold turns into one you don't.

His note from a wolf life, "Mark your ground round open meadow?": each animal now marks its own kind's place (a wolf the Deep Pines, a deer the Open Meadow, a hare the Clover Field, a mouse the Birch Edge, a moose the Reed Bank, a dormouse the Deep Pines), or its young's home when it has young, rather than wherever it happens to be. Place names in free roam's lines now take "the" ("Mark your ground in the Deep Pines: 1 of 3 posts").

### the title stag's eye (Dec 29)

His note: "why does the deer on the title not have an eye?" The title's stag now has a dark eye, as the hare and wolf have (a title-only copy of the stag; the game's own art is untouched). He also stands further left on the glen's bank, so the logo never covers his antlers on a short screen, and the wolf stands on the hill itself rather than the skyline.

### the stag on the bank of the glen (Dec 29)

His word: "Just put the deer on the side of the glen as we had before if making it drink is too difficult." The title picture's deer is the standing stag again, on the bank beside the river; the wolf on the hill, the logo, the Credits heart and the even TierZoo line stay.

### the title picture, fixed from his phone (Dec 29)

From his screenshot ("You tell me what's wrong"):

- **The wolf** stands on the far hill on every phone, the in-app browser included; it had stepped aside on any picture under 260px tall.
- **The doe** is drawn again: slim legs, a long neck down to the water and a small head with its ear up, so she reads as a deer drinking.
- **The logo:** the mayfly flies above the Y now, and the L and the Y are drawn whole (a copy of the wordmark for the free-roam title; the splash keeps the old one).
- **Credits** has its own heart icon, not How to play's book.
- **The TierZoo line** breaks evenly, so "yet!" never sits alone.

### title picture, Perks and field notes (Dec 29)

His notes: "No I meant don't show the level bar at all on title screen. No use for it there." "In the banner : A deer drinking at the glen, a wolf on the distant hill." "Perks collapsible on account screen." "Field notes - each species shown as they are in account screen, and only clicking them takes you to their respective notes."

- **Title:** just "Level 2" (or whatever your level is) at the top right, no bar.
- **Title picture:** a doe drinks at the river in the glen, and a small wolf stands on the distant hill. On shorter phones the wolf, then the doe, step out of the logo's way.
- **Account:** Perks fold open and shut, shut to start, with how many are unlocked.
- **Field notes:** each animal (and Places) is a tile, as on the Account screen, with how many of its notes you have found. A tap opens that animal's notes; Back to all notes returns to the tiles.

### the title on one screen (Dec 29)

His ask: "let's remove the tagline from the title screen. show level as a smaller bar above the game name in top right. Mute as a small button where it is without any text. I want to fit everything in a single screen at least in the title screen."

- **No tagline** on the free-roam title.
- **Level:** a small label and bar at the top right of the picture; the level row under Play is gone.
- **Mute:** an icon-only button at the top left, where Sound was.
- **One screen:** the picture grows or shrinks to fit the phone, so nothing scrolls, from an iPhone SE in Safari with its bars up to a Pro Max. On a short picture the deer and wolf step out of the logo's way, and on the very shortest the logo sits small between the corner buttons. While Abandon it? is asked, Keep it stands in for Continue.

### Credits and Send feedback on the title (Dec 29)

His pick from three mockups: "Build the first one". And his words for the credit: "Indie game inspired by TierZoo. Not affiliated with them, yet!"

- **Own row:** Credits and Send feedback sit side by side under Field notes, the same size at every phone width, one line each.
- **Feedback once:** the Feedback chip at the top and the footer link are gone from the free-roam title.
- **Credits screen:** the TierZoo credit in his words, and who made it.
- **The title's credit line** now reads "Indie game inspired by TierZoo. Not affiliated with them, yet!", with TierZoo still linked.

### who runs from whom (Dec 29)

His ask: "Make a top-down list of what runs from what and then embed it into the game. Right now I can just stand beside a wolf as a tiger and there are no runs. When the prey or a smaller animal has a clear visibility of me they should escape visibly. Else, I must be able to creep up and kill them."

- **One food chain table** (src/ui/roam/foodChain.ts), read by every animal on the map: grazing prey, animals passing by and the ones drinking at the river. Tiger at the top; then moose; wolf and deer; fox and hawk; hare; mouse and dormouse.
- **Seen, they run:** an animal that runs from you bolts, visibly, as soon as it can see you: you are out of tall grass or a thicket, in front of it, with no tree, rock or bush between you, and close enough for the light (6 steps by day, 4 at dusk, 2 at night). A small animal steps out of a big grazer's way. A grown moose faces down a wolf and can't be taken by one.
- **Unseen, you can take it:** creep up through tall grass, or from behind (grazing animals turn their heads now and then), and Pounce. A tiger can now take a wolf or a fox that never saw it, a wolf a fox. Food by its size.
- **Grazing prey looks up:** it keeps its head down to eat and looks round every few seconds, with a small mark over it while it looks. Move while it eats and stand still when it looks up. It no longer notices you by a coin toss.

### things to do while you wait, and birth luck back (Dec 29)

His picks for the waiting days: "Let's build one two and three after the current version is on test." And for birth luck: "Bring it back".

- **Teach the young:** beside your young, or as they follow you, give a lesson a day, 3 in all (leverets learn to freeze, pups to track, a calf to wade). Each lesson makes it likelier that a hunter's raid on them fails. +3 XP.
- **Make the home better:** pick up grass, moss or sticks a little way from your nest or den, carry it back and line it. 3 loads show as tufts round the nest, and each one helps the young too. +3 XP.
- **Mark your ground:** 3 scent posts stand round the place you keep. Mark all 3, and for 3 days the grass there hides fewer hunters and the night hunter often passes by. Tigers keep their own Mark here instead. +3 XP.
- **Birth luck:** a card as each life starts says how you were born ("A strong litter in spring, by the Clover Field") and whether hunters live close by; the goal sheet keeps the line. Near a quiet birthplace the grass hides fewer hunters, at the edge of a hunter's range more.

## 2.9.0: free roam on the test copy, after a full bug hunt (Dec 29)

His word: "I want to move it to test. Let's do one more comprehensive bug hunt." Free roam now plays on the test copy as it does on dev; live stays as it is.

- **The arrow keeps up:** it held on to an old target up to 3 tiles off; it now follows the goal as soon as it moves.
- **A ready mate comes to you:** a mate the game says is ready here stood in the middle of the place, however far from you; now beside you.
- **A young male tiger on his mother's ground:** the goal fell back to "Eat and grow" and pointed to water across the map; it now says "Find your own ground" and points to the nearest place he can mark.
- **Escapes that fit where you are (his note):** hiding needs cover under you (a hare's form is any flat ground), a mouse bolts for cover only with cover close by, a dormouse scurries up a tree only with one close, a moose swims only beside the water, a stag barks a warning only to deer near enough to hear; caught in the open, a small animal just runs. Four buttons at most, as before.
- **Buttons that match (his note):** Abandon it and Keep it share their row evenly on one line; the four title tiles keep their names on one line.
- **The goal sheet (his note, the dormouse):** a step with a long note puts the note on its own line under it, and every row lines up the same way.
- **Checked:** saves and resumes keep a nest, a den or young that follow, with no second celebration; 14 browser lives with no page errors; touch lives at phone size; PostHog shows no errors on dev.

## Free roam: dens where you stand; pups and cubs walk with you (dev copy, Dec 29)

His notes from a wolf life: the den was made a bit away from him, the goal waited at the spot where he chose Make a den, he had to walk back to the den to guard, and "the pups came out of the den, but nowhere to be found on the map".

- **The den or nest is your own spot:** a den, a hollow or a nest is made right where you stand, so the goal, the arrow and Guard, Nurse or Feed all point to that one place. For the she-wolf, the tigress, the hare and the mouse.
- **Out of the den, the young come with you:** pups and cubs walk behind you through their hunting lessons, as the moose calf already did.

## Free roam: a birth is celebrated; field notes on the title screen (dev copy, Dec 29)

His notes: "The birth of a young should be more of a celebrated event on the map." and, of field notes, "Add to title screen".

- **A birth, celebrated:** when your young are born, a "New life!" banner pops in ("3 leverets are born"), a chime plays and the phone buzzes; on the map a ring of warm light spreads from the nest or den, hearts and sparkles drift up, and the young appear one at a time with a small hop. For every animal that raises young: leverets, mouse pups, cubs, wolf pups and the moose calf.
- **Field notes from the title:** a Field notes button under the title screen's tiles opens your notes outside a life.

## Free roam: a season clock, and just the goal on the map (dev copy, Dec 29)

His notes: "Not Goal place, just goal on the minimap." and "can we make the weather clock more of a clock? It'll be like a marker through the current season with a clear visibility of the next n seasons to come?"

- **Season clock:** the box under the minimap is now a round dial of the year: four quarters, one per season, each with its own small picture (a flower, a sun, a leaf, a snowflake), spring at the top going round like a clock. A hand points at today and creeps forward through the day; the season you're in is bright with a tick for each day, the seasons ahead are paler. Under it, the season's name and when the next one comes ("Autumn in 3 days").
- **Just the goal:** the goal's place no longer gets a ring or gold name; every place has the same small diamond, and the goal mark itself gets a breathing orange ring so it is the mark that stands out.

## Wolf packs ease off the moose (dev copy, Dec 28)

His call: "Ease off maybe 20%". A wolf pack's bite now does about a fifth less harm to a moose (6 to 5 Health a strike). Packs still kill: in 16 test lives they killed 5 moose, and across 300 lives a cow's deaths to wolves went from 27 to 20.

## Free roam: no food dots on the maps (dev copy, Dec 28)

His note: "Food doesn't need a marker on the map". The small and big maps no longer dot every food spot, and the key drops Food. Places, the goal ring, water, your kind, your young, finds and the Falls stay.

## Free roam: your young on the map, and places on the map (dev copy, Dec 28)

His notes (Dec 28): "I can't see the leverets anywhere, and the goal of feeding them remains cryptic unless I do. Also - the minimap needs markers for places, especially the ones that are goal linked."

- **Your young, drawn:** a hare's leverets and a mouse's pups lie in a woven grass nest; a tigress's cubs and a wolf's pups lie in a dark den; once they come out, a tigress's cubs walk behind her, and a cow moose's calf walks at her side. Each is a small hand-drawn sprite in its species' own colours. The nest is set a few steps from you on clear ground, below you rather than under the map.
- **Feeding means going to them:** Feed, Nurse, Guard and Bring food work beside the young, a heart bobs over them while they still need you today, and the arrow leads to them, or back to them when you've wandered off (the bot runs found a she-wolf that stayed in another place for weeks; fixed).
- **Places on the maps:** each place has a small marker on both maps, and the place your goal points to has a bright ring. The big map names every place, the goal's place in gold.
- **No trap buttons:** with two steps open, the goal's own step comes first (the male wolf's Mate had been hidden behind Howl), and a wolf's Howl goes once the bond is built.

## Free roam: pool ripples, find cards, field notes, and your kind scatter from hunters (dev copy, Dec 28)

His notes from his latest play (Dec 28): ripples in the pool; better text and placement for finds, and results that go away in about three seconds, perhaps line by line; the other hares just stood there when a fox came ("Scatter and reassemble maybe?"); and his idea to keep the tidbits in a list the player can store.

- **Ripples:** rings spread out over the Falls' pool from where the water lands, and fade as they go.
- **Find cards:** a curious find now comes as its own small card: what you found, a short title, one fact, and a New note tag the first time. It goes by itself after about four seconds.
- **Lines one at a time:** the news line shows a sentence at a time and goes about three seconds after the last. When you are low on the screen, the line and the card move up top, so they never cover you.
- **Field notes (his idea):** every fact you learn is kept on this phone across lives: 24 from finds, 6 from the first time you meet each kind of animal, and one for the Falls. A find gives you a fact you don't have yet while any are left. Open Field notes from the goal steps or the pause menu.
- **Your kind scatter:** when a hunter comes, your own kind nearby bolt away from it, staying in view, then wait a moment and walk back once it has gone. This works for every animal with kin on the map.
- **A tigress keeps to her ground less tightly:** once she has called for the day, the arrow no longer pulls her home, and her finds come from her own ground first (the bot runs found her walking back and forth at her border).

## Free roam: the Falls redone, mates that wait for you, and the goal sheet fits (dev copy, Dec 28)

His notes from playing the jack (Dec 28): the waterfall looked nothing like one and still had land above it; in the mating season there was nothing to do where the mates were; the chip said Year; the goal sheet ran off his phone.

- **The Falls:** the river now starts at the very top of the map. Water pours straight down from the edge in bright white bands between layered grey rock, churns into foam in a wide round pool, and throws up spray and mist. Nothing is above it. The camera leans toward the Falls as you walk up, so the whole fall fills the screen.
- **A jill waits for the jack:** in spring and summer, once he's grown and rested, a jill is on the map whenever he can court one: where he stands if it's open ground, else in the Clover Field. He walks up to the hares and gets a big Chase button. The same goes for the male mouse and, once both his places are marked, the male tiger's tigress. The engine's own odds still decide the chase.
- **The goal button comes first:** a mate beside you now always gets the big button, ahead of drinking or eating.
- **Day, not Year:** the jack's chip reads "Litters 0/2 · Day 10/24".
- **The goal sheet fits:** it scrolls inside the map, with Show me the way and Back to the map pinned at its foot.
- **No sealed pockets:** a pass after the map is grown opens any patch of ground that trees and rock wall off.

## Free roam: curious finds, little goals, the Taiga and the Falls (dev copy, Dec 28)

His picks (Dec 28): "Build curious finds and little goals. Little goals are optional but provide a sliver of exp. Let's go with Taiga." And his idea: a waterfall where the river starts.

- **Curious finds:** each season every place hides one find, with one more at the Falls: a shed antler, a hawk feather, an old fox den, wolf tracks, a mouse nest or a bone. Walk onto or beside one to pick it up. You get a line about the animal and a little codex familiarity for it (deer, hawk, fox, wolf or mouse). Finds glint on the map and show on the big map in purple. Once you know the valley, a waiting goal's arrow leads to the nearest one ("Rut in 4 days · Look for finds").
- **Little goals:** each day brings two small, optional goals, such as drink before midday, eat three meals, watch another animal pass by, sleep in cover tonight, find something curious, or walk to a named place. Each one done adds 3 XP to the life's total. They show in the goal steps, with the season's finds counted underneath.
- **The Taiga:** the valley's biome has its name. The big map is titled The Taiga, and the guide and a new life's first line use it.
- **The Falls (his idea):** the river now starts at a waterfall. A stream on the high ground pours over a rugged cliff into a round plunge pool, with falling water, spray, and mist that shows at night too. It's a named spot with its own line when you come near, a mark on the maps, and a curious find each season.

## Free roam: his second round of play notes (dev copy, Dec 28)

- **Food fits the ground (his note).** Water plants and fish grow only by the water, grass foods sit at the edges of tall grass, and nuts, leaves and bark by the trees. Each place puts a meal by its water and two at its tall grass first.
- **A blocked goal gets a step to do meanwhile (his note).** While a goal waits for a season, the chip names the wait and the step, as in "Rut in 4 days · Explore", and the line says why the arrow points where it does. Once you're fed and know the valley, the arrow leads to cover to rest, not to more food.
- **The goal steps and the big map close** when you take a step or press an action (his note).
- **Season clock (his note):** the season and a pip for each of its six days sit under the minimap.
- **Call a bull is animated (his note):** the call rings out over the water, two bulls walk in, clash, and the winner stays beside her. Roars, howls and other calls send out rings too.
- **Moose against wolves (his note):** wolves now hunt in packs of two to four, a different pack each day. A healthy adult still kicks off one or two, but a full pack, winter snow, or a moose that is young, old, hurt or hungry is in real danger. This change is in the game's engine, so it holds on the board too.
- **Tigers hunt moose** in the woods and at the water, now and then.
- **Animals out and about (his note):** six other animals wander the valley each day. Never your own kind, never what hunts you, and never a hunter's prey. The first time one passes near you in a day, you learn a little about its kind (codex familiarity for deer, mice, foxes and wolves).
- **Dormouse:** it can't curl up to hibernate before it has the Fat to last until spring (the sweep's dormice slept too thin and never woke), and while it waits for autumn the arrow leads to food to store Fat.

## Free roam: every life checked and fixed (dev copy, Dec 28)

His notes (Dec 28): the tigress play, "sleep needs to show a transition from night to day", and "find bugs like these across all the species and fix them." Every animal, both sexes, was played through by a bot over four seeds each (56 lives) before and after the fixes.

- **Prey that notices you.** A tiger's or wolf's prey on the map (deer, calves, hares, voles) can see you coming. Some slip away, more often if you walk up in the open and less at night or from tall grass; the ones that stay can be caught, with a Pounce button once you're beside one. Prey are drawn as animals, with no food glow.
- **Tigers are solitary.** No herd of tigers stands waiting. A tigress marks a territory and calls for a mate from there; away from it, the chip says Go to your territory and the arrow points there. A male follows a tigress's scent to where she is. A rival that comes for a tiger is another tiger, drawn as one. A tiger or wolf is not ambushed in tall grass or attacked asleep in the open.
- **Wolves:** a young wolf's family waits where it was born until it leaves; once paired, its mate walks with it. A family howl no longer counts as the goal's step.
- **Jack and male mouse:** the arrow takes him to the kind of place a female's scent comes from (open ground for a jill, thick cover for a mouse, not where he fathered a litter before), then to her scent once it comes. A failed chase can be tried again while she's near.
- **Dormouse:** while it stores Fat for the winter, the chip says Eat to store Fat and food keeps glowing past full.
- **Mothers with a nest:** once the young are fed for the day, or while she is away from them, the arrow leads back to them.
- **Doe:** a herd that thinned out takes in strays, so a doe who rises to lead the herd can still settle it in the Glen.
- **The arrow no longer flips back and forth** at the crooked edge between two places. It sent animals walking to and fro until they died of thirst; now, when the goal is a short walk away, it points straight there.
- **Once a day:** nursing, a den's work, calling and howling can be done once a day, and the line says so. A win no longer ends with "That is done for today".
- **Young animals** are left out of the night hunt, and the tall grass holds no hunter on the first day.
- **Sleep fades through the night (his note).** The evening darkens to deep night, holds, then dawn comes up slowly to morning over about four seconds, with Zzz over you; the morning's news comes after. A bug that undid the night once the fade finished is fixed.
- **The big map** is one frame, filling the width of the phone, with its key below it; the key lists only what is on the map, and You is always marked.
- **Goal chips** say what is in the way: Find thick cover, Rest first, Goal out of reach, Follow her scent. Grown animals with nothing to do get a plain "Eat well."

## New look for every screen outside the map (dev copy, version still 2.8.0)

His ask (Dec 27): "redo the settings, species selection, and other screens as well. The whole game should be polished by the end of it."

- **One look, the map's own.** Every screen outside the map now uses the same 16 colours as the animals and the free-roam map, with the same dark outline and flat fills: paper panels over a pixel meadow, chunky pixel buttons that press down when tapped, green for the way forward, red only for erasing or abandoning. The frames are tiny pixel grids drawn in code (`src/ui/uikit.ts`, `src/ui/theme.css`), so they stay sharp at any size. The play screen and the free-roam map keep their own styles for now.
- **One readable pixel font.** Pixelify Sans (open font licence, bundled with the game) for all screen text; the game's own pixel letters stay for titles and the logo.
- **Every screen opens with a green title bar and a Back button at its top left**, in the same place on every screen.
- **Title screen:** one big green Play button (it was Begin), then How to play, Codex, Account and Settings as four picture buttons, and the level as a meter. With a life still going, Continue your life comes first and the second button reads Start a new life.
- **Settings:** each switch is a row with its explanation inside it and a little sliding switch on the right, in groups for Sound, Motion, Play and Privacy.
- **Species:** each card shows the animal standing on a patch of sky and grass, then its name and Gene Points; locked ones are greyed with a lock. The female/male pick still opens in the tapped card, as two big buttons with ♀ and ♂.
- **Birth:** the newborn stands in its season's colours above the birth luck rows; the name box and Into the wild are bigger.
- **Build, intro, codex, account, how to play, feedback, the end of a life and the find screens** use the same panels, rows, tags and meters. The intro, codex and account show the game's pixel animals in place of emoji.
- **Privacy and terms pages** use the same colours (paper on the meadow), kept in the phone's own font for easy reading.
- **New art made with SpriteCook (his note: "a comprehensive update rather than simple cosmetics"):** the title screen is now a picture, a river valley with the free-roam stag, wolf and hare in it and a new MAYFLY wordmark over the sky. The same wordmark now shows on the opening splash (his ask), over the deer and wolf face-off, with the splash's timing unchanged.
- **New icons:** one SpriteCook icon set for the whole game (play, how to play, codex, account, settings, sound on and off, feedback, back, lock, the Health heart, Food acorn and Energy lightning, and icons for eating, sleeping, mating, safety, hiding and winning, ready for the free-roam buttons). The meters on the play screen use them too.
- **The menus use the free-roam animals** (stag, wolf, hare, moose, dormouse) wherever free roam has them.
- **The play screen** (the board) now sits in the same paper frame, with paper bars, sheets, cards and the tour's speech bubble.
- **Free roam in the same look:** the map sits in the paper frame; the meters, goal chip and place sign are paper tags with the SpriteCook icons; news shows in a text box at the foot of the map like the old games; the goal steps, pause, encounter choices and the end of a life use the paper sheets and pixel buttons; the A button has a paper face so its icon always shows; Who will you be? uses the free-roam animals on the meadow. Styles only: free roam's rules and controls are unchanged.

## Free roam slice (dev copy only, ?roam)
- A first playable slice of free roam: a stag in one autumn region, out to win three hinds. Walk with the D-pad or the arrow keys; one action button shows only when there is something to do (Drink at the river, Eat clover, Court a hind, Sleep at dusk). Tall grass hides wolves; at dusk a wolf comes out and runs you down on open ground; either flips the map to the game's scene for Bolt, Hide or Fight.
- The day runs in real time while you roam and stops while a choice is on screen. The light changes as one gentle tint, Emerald style: cool morning, warm dusk, clear blue night, always readable.
- The goal stays in view (his note): a chip at the top says the step you're on (Find the hinds, then Hinds 1/3), a gold arrow at the screen's edge points to the goal when it's off screen, and tapping the chip opens the steps with what's done, what's next and the days left.
- The goal arrow is small and blinks toward the target (his note), with a sprite for each of the eight directions and a ninth that marks the target once it's on screen; it changes sprite only while it's off, so turns blend. The marker over you is white now, so it never reads as the goal arrow.
- Locked goals (his note): a young stag starts with small antlers, and the hinds only take a grown stag. Antlers grow overnight if you sleep with Food at 40 or more. While the next step is locked, the arrow points to what unlocks it (food, then cover to sleep in, or cover to rest when you're too tired), the chip says what to do ("Eat to grow", "Sleep to grow", "Rest first") with a lock, and the steps sheet shows the locked step and why.
- Free roam now runs on the game's own engine (Dec 27): a real stag life with his real meters, foods, threats and odds, growing up and the autumn rut. Each choice on the map (eat, roar, spar, rest, sleep, a hunter's choice) runs the engine's own action, and each dawn runs the rest of an engine turn (the world moves, a day's upkeep, the day's event, a day older). Water stays a free-roam meter for now; going a day without water costs Health.
- The goal chip and steps come from the engine's goal sheet, so they read the same as in the game. Locked steps show the engine's reason (for example, maturing in 5 days); the arrow points to food or cover while you wait.
- The stag is born late in summer and grows up as the autumn rut opens; the map's colours follow the engine's season (summer green, autumn gold, winter snow). Foods on the map are the ones the engine lets this stag eat here today, drawn as their own sprites. Hunter choices keep to four buttons.
- One map (Dec 27): the game's eight places are stitched into one valley, laid out as the engine's map has them. Each place has its own look (open meadow and clover with tall grass, birch and pine woods, the river at the Shallow Ford and the Reed Bank, rock on the Windy Ridge, a spring pool in the Sheltered Glen). Trees or rock wall each place off, with a gap and a dirt path wherever the game has a path, so the Glen is reached through the Deep Pines as in the game.
- Walking into a place makes it the engine's place: its foods, hunters and events, and the place's name drops in as a sign at the top. The goal arrow follows the paths, pointing to the gap into the next place on the way, and the steps sheet says which place that is. Hinds you have won walk behind you, and bringing three of them into the Glen as the rut ends or in winter wins the life on the engine's own rule. A hare and a moose drink at the river.
- Fixes from his first play (Dec 27): the map no longer squashes flat after a life ends (it was sized while the map was turned over for a choice). While the goal waits (growing up, or the season), the arrow points to something worth doing now (water when it's low, food until he's well fed, then a place he hasn't seen yet) and only to cover once dusk comes. Whatever the goal, a parched or starving animal is pointed to water or food first. With three hinds won, the arrow and the chip both lead to the Glen.
- An ambush now gets a beat: the D-pad lets go, the alarm shows what happened, the map holds a moment before it turns over, and the choices stay dimmed and take no tap until the pack has arrived. The result shows after its animation, with its button a moment later. The scene matches the place you were in.
- The D-pad walks eight ways (his note): it's one touch surface that follows your thumb's angle, so you can slide round it without lifting, and the corners walk on the diagonal. Two arrow keys held together do the same. Walking into a wall at an angle slides along it.
- More animals (Dec 27): free roam opens on a picker of the animals that walk (stag, mouse, hare, moose, wolf, tiger, dormouse). Tap one and the same button becomes the Female or Male choice. Each life runs on the engine as that animal: its own start place and season, foods (hunts for the wolf and tiger), goal and goal actions (Court, Nest, Call a bull, Fight, Leave home, Howl, Mark here, Hibernate). Your own kind stand at their ground, or wherever the game says a mate is, and the courting actions work beside them. Each animal's own hunter lies in the grass (a fox for the small ones, wolves for the big ones, a strange wolf for a wolf), and the choice scene shows that animal and that hunter. The hawk and the mayfly wait, since they fly.
- Controls (his notes, Dec 27): an Xbox-style thumbstick on the left replaces the arrows. It walks any of eight ways, a light push walks and a full push trots, and it's drawn in the game's pixel style. The action button on the right is the A button. On a computer the stick gives way to key hints: WASD or the arrows to walk (two at once for a corner), Space or Enter for the A button, E for the small one, 1 to 4 for a choice, G or Tab for the goal, Esc to pause. Every button shows its key. A gamepad works too (stick or cross, A, B, X, Y, Back, Start).
- Choices play right on the map (his note, Dec 27): no flip. The hunter walks in, the camera eases in on the two of you, and the rest of the map dims. The alarm shows first, then the choices, dimmed for a moment so a tap already on its way can't count. The result plays on the map (a hunter giving up and leaving, or a lunge and a hit with a flash and a small shake), and its words and button come after.
- The goal arrow (his call, Dec 27): it locks on only for goals you can see and reach, like your own kind to court, a rival or a named place like the Glen, and holds that spot until you reach it. For needs like eating and growing up it stays away. Food nearby, the nearest drink when Water is low, and cover at dusk glow softly instead, and the chip shows progress ("Growing up: day 2 of 6"). The arrow still shows if you ask for it (Show me the way on the goal sheet) or stand still for a while.
- Balance for the small animals and the tiger (Dec 27, on dev, his to adjust): Water drains 38 a day (was 46) and a drink gives 60 (was 50); each place has one more food spot than its Food, two at least (was its Food); food glows from 16 steps away (was 12). The numbers sit at the top of roamWorld.ts (WATER_PER_DAY, DRINK, GLOW_REACH) and in roamMap.ts. A careful player following the glow kept every animal fed through 16 days in my runs.
- Your move in a choice (his note, Dec 27: he picked Bolt and the fox bolted): your animal plays what you pick. Bolt runs you off with the hunter giving chase, Hide or Warn crouches you low while it sniffs round, Fight lunges you at it, and Keep eating holds you still. Then the hunter gives up and leaves, or catches you with a flash and a shake. Checked for all seven animals and every choice each one gets.
- Food stands out (his note, Dec 27): each food spot sits on a pale patch of bare earth with no grass over it, the food has a dark outline, and while you could eat, it glows with a twinkling star, bright at night too. Nothing else is scattered on a food spot. While you're growing up the chip says "Eat and grow: day 2 of 6", or "Eat: your Food is low".
- The doe (his question, Dec 27: why only the stag?): the deer picker now offers ♀ Doe and ♂ Stag, and every animal's picker uses its real names where it has them, as the main game does (Tigress, Jill and Jack, Cow and Bull). A doe's herd walks with her, up to five herd-mates shown, fewer as the game loses them. Her goal is the game's own: win the herd's trust (each day with them, each warning, each place walked toward the Glen), challenge the does above her with the Challenge button, then, as leader, take the herd to the Sheltered Glen before winter ends. In autumn the stags rut in the meadow's clearing. Five test lives: three won, two lost to wolves.
- Fixed: a choice could open with no buttons the moment a life ended in tall grass, and the "full antlers" morning line showed for every animal.
- His first casual play (Dec 27), every note fixed:
  - Play is free roam on the dev copy, always. Before, Play opened the hex board and only a small dev button opened free roam, so it depended on which one you pressed (and a reload after leaving went back into free roam). The life you're living is kept on the phone, so Continue on the title carries it on.
  - The letters are Nunito, a round, open font that reads easily on a phone, in the menus, the help and the game. The pixel look stays in the frames, icons and wordmark.
  - The Chew or Graze button no longer sits there all the time. It was the game's "eat the same again" action, which the map never meant to offer, and pressing it did nothing. Sleep and Rest now always get a button when it's time.
  - Water counts: under a quarter you're thirsty and tire faster; at nothing you lose Health until you drink (about two days to the end). Before, it only cost a little Health at dawn when it was at nothing.
  - The goal arrow keeps clear of the goal tag, the place sign and the news box.
  - Walking steps tile by tile: about a quarter of a second a tile at a walk, quicker at a full push, each step easing onto its tile, with the feet in time.
  - Wolves hunt the deer, the moose and the tiger as a pack of three, once a night, all drawn on the map and in the choice.
  - A minimap in the corner: food you could eat, water, your own kind, the goal and hunters that have seen you. Tap it (or M) for the big map and its key. The day waits while it's open.
  - Screens fit one phone screen: How to play (now about free roam), Codex, Settings (only what applies to free roam) and the title. Account is a little over.
- Found in the review and fixed: a held key kept walking after switching tabs; the day ran on while the goal steps were open; the arrow and food glow pointed across the river; "Keep eating" was offered when you weren't eating; a wolf came back right after every choice at dusk; "A strange wolf were lying low"; a choice with a second key in a corner took an extra step; the hex board's setting could be lost after a visit; Tab was taken over.
- Free roam now has sound (each place and season, footsteps, meals, drinking, hunters, results, the end of a life), a pause box with How to play, and each life counts on your account (XP, level, mastery, wins), shown at the end.
- Dec 28: Settings and Account fit one phone screen too (the save code folds away under "Show the code"; Account shows each animal as a small tile). A stag's choices no longer mention a herd he doesn't have: "Bound away" and "Bark a warning to the deer near you". A doe keeps "Bolt with the herd".
- Only on the dev copy: not on test, live or the store apps.
- New art (Dec 27, SpriteCook): every animal on the map (young stag, grown stag, hind, wolf, hare, moose) is a new 16 px sprite in the game's own colours with its dark outline, with a four-frame walk while it moves. Trees (oak, birch, pine), bushes, boulders, crags, tall grass, reeds, cattails, ford stones and clover come in summer, autumn and winter sets, and the ground carries small flowers, leaves, mushrooms, pebbles or snow by place and season.

## Store apps (on the dev copy, version still 2.8.0)

Getting the iPhone and Android apps ready for the App Store and Google Play.

- **The apps build the board.** `npm run build:app` makes the live build with the Phaser board switched on and sets the apps' version to the game's (2.8.0, build 2080000). `npm run app:sync` uses it. The hex demo button is test-copy only, and the live check now fails if it slips in.
- **Clear of the clock and the home bar.** In the iPhone app the page runs under the status bar, the camera and the home bar; the game now keeps clear of them. A normal browser tab doesn't move.
- **Android's back button closes the open menu, sheet or card first**, and otherwise sends the app to the background instead of closing it.
- **New app icon and launch screen.** The phone apps used the old 1.5.0 yellow icon. They now use the deer-under-the-sun icon the website has (`npm run icons` writes the sources in assets/, `npm run app:icons` makes every size), with an Android adaptive version and the icon on the dark launch screen.
- **Privacy policy and terms of use for the stores.** The privacy policy names Akshay Rathore as the maker (publishing as Mayfly), says the apps now count plays and report errors like the website, how long counts are kept (Google Analytics 2 months, PostHog up to 2 years), that the game isn't directed at children under 13, and what rights players have. A new terms of use page (/terms) comes from the 2.5.0 draft, without cloud saves, which aren't built yet. Both dates are set to the store release day when it ships.
- **Bug fix: the turn counter no longer reads past the end of a life.** A life that ran its full length showed "Turn 25/24" behind the end card; it now stops at the last turn. The hare's goal line had the same slip ("Turns lived: 26/24" after its year); it now stops at 24/24 like the short goal. Both found by an automated phone-size playthrough.
- **Far mountains fill the sky on tall phones.** On a tall screen the scene was mostly empty sky with the animals in a strip at the bottom. Two paler ridges of far land now rise behind the hills, taller the taller the screen, with snow on the peaks in winter and a far line of pines in the forest. The sun moves up above them. The ground, the animals and the weather are drawn as before.
- **The change numbers on the bars no longer cover a value.** The little +7 or -14 that shows when a bar moves floated up over the bar above it, where it hid that bar's number on the second row. It now shows just left of its own value, on a small dark chip.
- **Species cards line up on narrow phones.** On a phone 360 wide or less, the Gene Points chip sat beside the name for short names and under it for long ones, touching the text below. It now always sits under the name there, with a little room.
- **The top bar fits the smallest phones.** On a phone 320 wide the turn count was cut off ("Turn 19/3") and the goal chip was clipped. There the Status button now shows only its dot, green or red with a !, and the turn, season, weather and goal fit.
- **An opening splash.** The game used to open on a blank dark screen for a moment (about 2.5 seconds on a mid-range phone). It now opens on a full-screen face-off: a deer walks in from the left and a wolf from the right on the spring meadow, MAYFLY fades in above them, the wolf crouches, both lunge with a white flash, and it fades into the title. About 3.4 seconds; a tap skips it; with reduced motion it shows the face-off still for a moment. Its first frame (`public/splash-0.png`, made by `npm run splash`) shows before the game's code has loaded, and the big script now sits at the end of the page so the browser paints the splash first. Akshay's idea (Dec 26).
- **Play counts get past ad blockers.** Blockers such as uBlock and Brave hide posthog.com, so some players never showed up (on Dec 26 itch counted 3 new players and PostHog saw 1). The game now sends to PostHog through its own address (`/m/` on the Worker), which passes everything on unchanged. On itch and in the apps it uses the Worker of the same copy. The privacy policy says so, and the offline cache skips these calls.
- **Play counts and error reports work in the apps**, with the Settings switch as on the site. Every event says which one it came from: `platform` is `ios`, `android` or `web`.

## 2.8.0 (on the dev and test copies)

The first Phaser version of the map: each place is a board of spots you walk around. Dev and test build it; live does not yet.

- **One place, one board.** You walk two spots a turn (the herd three), see the place next door near an edge, and tap it twice to cross. No Travel button; hawks tap a place to fly, two places off from World.
- **Tiles you can read.** Colour shows danger, clumps show food, leaves show cover, a heart marks a mate. Spots you can reach this turn have a bright ring. Rain, snow, mist and cold show over the board.
- **The scene on the back.** The board flips to the scene for hunters, mates, young, growing up and results, and every flip plays its animation before any card. Crossing into a new place plays first.
- **Four buttons at most.** One eat button with your last food first, a carcass on its menu, Nurse asks one turn or until weaned, Keep eating is a double tap on a food in the scene.
- **Herds walk to the edge.** Following or leading the herd walks toward the next place before crossing; goal lines say about how many turns the Glen is.
- **Cleaner board.** You stand alone on it; the herd or pack shows on the scene. A menu no longer zooms the board out.
- Tour, guide and tips teach the board; Settings notes are shorter.

## 2.6.18 (on the dev copy)

- **The first life is the mouse again, for everyone** (his call: "Let's scratch that idea altogether. Mouse only for now."). 2.6.17's random first lives and its `first_arm` tag are taken out; the game plays as 2.6.16 did. The version moves on to 2.6.18 so test never steps backwards.

## 2.6.16 (on the dev copy)

- **The folded Experience line reads cleanly on a phone.** It now shows "Experience +110 XP" on one line, with "Level 2 reached" in smaller type under it on a level-up, and Details at the right. Before, on a narrow phone the ▲, the XP and the level note each wrapped into their own column (his screenshot, iPhone, Dec 21).
- Built on 2.6.15.

## 2.6.15 (on the dev copy)

- **A mouse win reads as a beginning.** The end line is now "Two litters weaned. Your line goes on." (was "Two litters weaned."), so the first win doesn't read like the end of the game. PostHog's `life_end` cause for a mouse win changes to match.
- **The first-hurt tip says how to heal.** "That cost me Health. Tap me to rest, and I will heal." (was "Resting helps me recover."). Tapping your animal in the scene rests, as How to play says.
- Built on 2.6.14.

## 2.6.14 (on the dev copy)

- **The end screen is counted.** A new PostHog event, `summary_action`, says what a player did there and after how many seconds: Live again, Main menu, opened Experience, or left the game (the page hidden or closed). It carries the species, how the life ended and which life it was. Nothing on screen changes.
- Built on 2.6.13.

## 2.6.13 (on the dev copy)

- **The end screen leads with what's next.** Right after the line on how the life ended come what it opened (a new species, a new mutation, a mutation upgrade, a new perk), then Live again and Main menu. The Experience sums (the XP table, the level, mastery and codex bars) fold under one line, "Experience +52 XP", with Details to open them. Your litters and the Gene Points note show below the buttons. Nothing about XP or unlocks changed, only the order. Why: in PostHog, most players who finished a first life closed the game from this screen, where Live again sat under the 8-row table.
- Built on dev's 2.6.12 with 2.6.5 (text overlap fix).

## 2.6.12 (on the test copy)

- **Wolves have no rank any more** (his call: "Call it bond"). A wolf with a mate building their bond sees "Back down: Costs a little bond." Backing down from a strange wolf there takes half a point of bond, and the line says your mate saw.
- **The strange-wolf fix.** At every other wolf stage (with the family, alone, carrying, at the den, teaching) backing down no longer costs anything hidden: you go the long way round, Energy -6, with or without your mate or family.
- The "You lead the pack now" and "Rank" goal lines are for deer only. Deer keep rank.
- Built on 2.6.11. The dev copy's 2.6.5 (text overlap fix) is not in this build.

## 2.6.11 (on the test copy)

- **The hawk plays female or male.** The pick shows plain ♀ Female / ♂ Male. The female keeps the life the hawk always had, and old saves stay female.
- **The male hawk** builds the nest with his mate; then she broods the chicks and he hunts for the family with his Senses and Mobility. A catch made away from the nest is carried in his talons: fly it home and it drops on the nest as he lands, or eat it yourself (Food +12). The voles right by the nest are warier (-1), but a catch there goes straight up. If nothing reaches the nest for 3 turns a chick weakens; his own hunger does not starve them. While she sits on the nest a rival hawk raids it half as often. Four catches home and the chicks fledge: the same win as hers.
- **The cow moose's mutation is now Strong Kick** (his call: a cow has no antlers). Same effect: +1 when she kicks at wolves, and awakened, wolves take a calf half as often. Its price now reads as her big frame in the close trees. The bull keeps Broad Antlers.
- In the 300-life bot test the male hawk wins 48% (female 44%).
- Built on 2.6.10. The dev copy's 2.6.5 (text overlap fix) is not in this test build.

## 2.6.10 (on the test copy)

- **The deer and the moose play female or male.** The pick shows ♀ Doe / ♂ Stag for the deer and ♀ Cow / ♂ Bull for the moose. The doe and the bull keep the lives they always had, and old saves stay a doe and a bull. The mayfly and the dormouse stay unsplit (his call).
- **The stag** keeps his own stag rank, from 4 at birth, and it does not reset after the rut. Grown, he spars the stag ranked just above him with Strength and Stamina in any season but winter; his warnings earn respect that steadies his next spar. In the autumn rut he roars to gather hinds: the higher his rank, the better his roar, and the top stag draws two at once. Roars cost Food as well as Energy, and rivals may walk in and take a hind. He wins by holding three hinds in the Sheltered Glen, the winter range, as the rut ends or in winter. His calves are fathered, and their mothers raise them.
- **The moose cow** calls a bull from the water's edge (Shallow Ford or Reed Bank) in the autumn rut, with her Senses. She carries the calf through winter, which costs more Food, and it is born at the start of spring, sometimes twins. Wolves at her place may take a calf, so she keeps it away from them. She wins when her calf lives through its first spring. Broad Antlers reads differently for her: +1 when she kicks at wolves, and awakened, wolves take a calf half as often.
- In the 300-life bot test the stag wins 30% (doe 30%) and the cow 49% (bull 46%).
- Built on 2.6.9. The dev copy's 2.6.5 (text overlap fix) is not in this test build.

## 2.6.9 (on the test copy)

- **The species screen's pick works like Live again.** Tapping the mouse, hare, tiger or wolf now turns its card into the two ♀/♂ buttons in place of its text, the same main buttons as on the end screen, rather than small buttons under the goal. Tapping the card again goes back. Other species start as before.
- Built on 2.6.8. The dev copy's 2.6.5 (text overlap fix) is not in this test build.

## 2.6.8 (on the test copy)

- **Live again asks female or male.** On the end screen, "Live again as" for the mouse, hare, tiger or wolf turns into the same ♀/♂ pick as the species screen, so the next life starts as the sex you choose. Before, it quietly reused the last pick. Other species go straight on as before.
- Built on 2.6.7. The dev copy's 2.6.5 (text overlap fix) is not in this test build.

## 2.6.7 (on the test copy)

- **The mouse and the hare play female or male.** The picker after the species shows ♀ Female / ♂ Male for the mouse and ♀ Jill / ♂ Jack for the hare. Old saves and lives started before this are female, the life they always were.
- **The male mouse** has no nest. When he catches a female's scent he goes to her nest and courts her with his Wits and Senses; sometimes another male is there first and he has to chase him off. He wins by fathering litters with two different females, and she raises the pups.
- **The jack** runs in spring and summer. He chases jills across the meadows and open ground with his Speed and Stamina, gets boxed off when she says no, and sometimes has to drive off another jack. He wins with two litters fathered and a full year lived. Scattered Young, the hare's signature, gives him speed on every chase.
- In the 300-life bot test the male mouse wins 19% (female 16%) and the jack 50% (jill 51%).
- Built on 2.6.6. The dev copy's 2.6.5 (text overlap fix) is not in this test build.

## 2.6.6 (on the test copy)

- **Results wait for the animation, across the game.** When a turn has a result card (a hunter's attack, a hurt, a birth, a goal step, the end of a life), the card now comes only after the turn has played on the scene: your meal or hunt first, then the hunter's strike or your Hide or Bolt, then the card. Before, the card could land on top of the attack, or before a hunt that only played after you closed the card. The meters change when the card shows. Continue, Enter or a tap on the scene during the moves plays them to their end and shows the card at once. A routine turn's signature note waits for the moves too, and a shortcut (Rest, Nurse, eating on repeat) shows its last turn for a moment before its summary. With reduced motion or the plain emoji scene nothing moves, so results show at once as before.
- The test copy gets 2.6.6 on top of 2.6.4, without 2.6.5's text fix, which stays on the dev copy for now.

## 2.6.5 (on the dev copy)

- **Text no longer lands on top of the scene.** On a short phone screen in a threat, the scene squeezed below its own picture and the threat's box spilled over the tip under it. The scene now keeps its height, the older feed lines give way first, and the tip keeps to a few lines with its links stacked at the right, so a threat's turn fits on a phone. On a very short screen the page scrolls a little instead.

## 2.6.4 (on the test copy)

- **Wolves and tigers grow up sooner, in place of 2.6.3's longer lives.** A wolf is grown at turn 3 (was 5) and a tiger at turn 4 (was 6), so there is time to finish the family life. Lives are back to their old lengths: wolf 30 turns, tiger 34.

## 2.6.3 (tried on the test copy, replaced by 2.6.4)

- **Wolves and tigers live 4 turns longer.** The family lives added in 2.6.0 take more steps, so there is more time to finish them. Wolf: 30 to 34 turns (old age now starts at turn 28, was 24). Tiger: 34 to 38 turns (old age at 32, was 28). Other animals are unchanged.

## 2.6.2 (on the test copy)

- **Your wolf's company follows its life.** Your birth pack stands behind you only while you live with it. Once you leave, you are alone in the scene and the deer hunt reads "Hunt a deer alone". When a mate answers, they stand beside you and run with you on hunts ("Hunt deer with your mate"). Once the pups are born they sit at your feet at the den, and follow you and your mate on the hunt ("Hunt deer with your mate and pups").
- **The tigress's cubs show too.** They sit with her at the den and follow her once she starts teaching them.

## 2.6.1 (on the test copy)

- **Pick the sex right after the species.** Tapping the tiger or the wolf on the species screen turns its card into a Female / Male pick, so you choose before the build screen. The build screen shows your pick beside the goal.
- **Plain labels with symbols.** The picks read ♀ Female and ♂ Male, or ♀ Tigress for the tiger, since the tigress has a real name. No more "she-wolf".

## 2.6.0 (on the test copy)

- **Pick your tiger's or wolf's sex.** The tiger and the wolf come as Female or Male, and each sex lives a different life with its own goal. Other animals are unchanged. Old saves load as males, the way they played before.
- **The tigress raises her cubs alone.** Mark one place as your territory and call for a mate there. A male answers, stays two days, and goes. Carry the cubs for 4 turns (you get hungrier), then make a den in thick cover and nurse them for 2 turns. Then teach them: two big kills with the cubs watching win the life. Go too hungry at the den and a cub dies.
- **Wild dogs can come near the den.** A pack of wild dogs (dholes) may find your den while you nurse. Stand your ground over the cubs, or carry them to thick cover next door, which takes a turn more of nursing. Lose the fight and the dogs take a cub.
- **The male tiger roams and fathers cubs.** Mark two places away from your mother's ground. Walk through them to keep them: a mark you stay away from for 10 turns fades. Now and then a tigress's scent turns up at one of your places. Go there and court her (Wits and Senses). Two litters fathered win. You never see the cubs: she raises them.
- **The wolf is a family pack now.** The alpha ladder is gone. Grow up with your family, leave to find a mate, and howl until one answers. Build your bond by howling and hunting together (a male also lets her eat first on your first shared deer), then mate. She digs a den in thick cover and guards the pups while he brings food. Lead the pups on their first deer hunt to win. A strange wolf from another pack takes the place of the old pack-mate challenge, and holding your ground in front of your mate builds your bond.
- **Signatures read differently for each sex.** Rally Howl awakened: a female guards the den for free, a male brings 3 less Food to it. Ghost Stripes awakened: a tigress's cubs learn all they need from one kill, a male's missed stalk or ambush costs half the Energy.
- **Mating stays in words only**, one short line, with no animation.

## 2.4.3 (on the test copy)

- **A shorter card after every encounter.** When a hunter or a rival comes for you, the card over the scene is now one line that says what it did and what it did to you, like "Hawk dived: you were hurt." or "Fox pounced: you weren't hurt." The big heading ("That hurt", "Close call, survived", "Life over" when a hunter kills you) is gone; a kill shows its cause, like "A rival tiger killed you." Details stays beside the line.
- **The meters show what changed.** The Health, Food and Energy chips are gone from every result card. The meters on the scene now move as soon as the card appears, with the change floating up beside each number. Before, they kept the old numbers until you went on to the next turn.
- **No "Tap or press Enter" line.** The Continue button under the scene is the way on, and tapping the card or pressing Enter still works.

## 2.4.2 (on the test copy)

- **Every place sounds like itself.** Each of the eight places has its own background now, in place of one for each kind of place. Open Meadow has a light breeze and larks. Clover Field hums with bees in spring and summer. Birch Edge has leaves stirring and a woodpecker drumming. Deep Pines has low wind in the needles and creaking trunks. Shallow Ford has water running fast over stones. Reed Bank has slow water, swishing reeds and ducks. Windy Ridge has strong gusts with a whistle, and the Sheltered Glen is quiet, with a small stream and soft wind.
- **Every season sounds like itself.** Spring brings more birdsong and frogs by the river, summer brings crickets and a hum of insects, and autumn brings gusts of falling leaves and a moose bellowing far off. Winter stays muffled and cold, with no birds, as before.
- **The weather goes over both.** Rain's hiss takes the place of the background, mist muffles the whole place, and still air all but silences it. Birds, insects, frogs and ducks go quiet in rain, cold and still air.
- **Test copy only: hear any place or season.** The Test sheet has a Place sound row and a Season sound row. Pick one to hear its background while you play, and pick Where you are or Real season to go back.

## 2.4.1 (on the test copy)

- **Test copy only: the Test sheet plays a hunter's attack in order.** The fox shows its tail and slinks out, the swallows swoop in, the pack creeps up, and only then does the attack land, with the sounds in the same order. Before, the strike came first and the approach after it. A real life was not affected: a hunter arrives on one turn and strikes on the next.
- **Red marks wait for the hit.** When a hunter hurts you or takes one of your herd, the small red marks now appear when the attack lands. Before, they were on the ground from the first frame, before the attack had happened.

## 2.4.0 (on the test copy)

- **Hunters hunt you on screen.** A hawk's shadow crosses the ground first, then it circles above you while you choose. When the turn plays it folds and dives with a falling whistle: you dart into the grass and it pulls up empty, or it strikes (a white flash and a small red mark), or it carries you off. Wolves creep in low from the right one at a time and crouch while you choose; then one lunges. A deer or moose herd can lose one of its own: it is dragged off, with a short distress cry, and the herd scatters a step and comes back. The fox shows its tail in the grass before it slinks out, rival animals face off, swallows skim through, a trout leaps with a splash and crows wheel around a hawk. Hide sinks you into a tuft of grass and Bolt dashes you off and back. Tap the scene to skip to the end. Nothing about the odds or the results changes: the picture plays what the turn already rolled.
- **Your own hunts look like your animal.** A wolf's pack fans out beside it, a tiger crouches low in the grass and makes one long leap, and a hawk's stoop on a hare drops from high in the sky, kicks up dust and shakes the scene.
- **Summer thunderstorms.** A summer Rain Storm darkens the sky to slate, clouds roll in, rain falls and splashes, and lightning strikes every few seconds with thunder after it: a sharp crack when it is close, a low rumble when it is far. Spring and autumn storms are rain only. The birds stop and the rain hisses instead. When it clears, the rain thins out.
- **The weather shows.** Mist drifts across the lower half and muffles the place's sound, a Cold Snap frosts the scene's edges and shows your breath, Warm Light tints the scene with a heat shimmer and insects humming, Rising Air lifts pale columns for a hawk, and the day's rain or snow falls lightly.
- **About 85 new sounds.** Footsteps on each kind of ground, travel sounds for a herd, a pack, a hare and wings, each kind of hunt, digging, wading and pawing through snow before the crunch, the cries of young (fawn, pup, cub, chick) and a short distress cry when one is lost, the moose's antlers, the hare's boxing, a wolf's howl and more. Group sounds are made by as many animals as the group has.
- **A speaker button on the play screen** mutes all sound at once, and turns it back on.
- **Vibration.** Your phone buzzes when a hunter's attack hits you (Android and the phone apps; iPhone browsers can't vibrate). Switch it off in Settings.
- **Reduce motion.** A new switch in Settings shows hunts, weather and flashes only as they end, with nothing moving. It also turns on by itself when your device is set to reduce motion.
- **Test copy only: a 🧪 Test button** on the play screen's top bar opens a Test sheet. It plays any hunter's attack (and how it ends) or your Hide and Bolt on the scene right away, shows any weather, and plays each new sound on its own. Nothing in the life changes, and the live game has no such button. The `?piece=` and `?weather=` address switches are gone.

## 2.3.7 (on the test copy)

- **The place you are in is on the top bar.** It sits between Menu and the speaker, where the name Mayfly was. The second bar now shows the turn first, in bold, with the season and the weather under it, then the goal and Status. The tour shows the place and the turn as two steps.

## 2.3.6 (on the test copy)

- **Two top bars on the play screen.** The single bar was crowded on a phone and cut the turn count short. The first bar now holds Menu, the name Mayfly, a speaker button and How to play. The second holds the place, the turn, the goal and Status. The speaker button turns every sound off or on, like the Sound chip on the title screen. (2.3.5 was used for a change that was taken back, so this patch is 2.3.6.)

## 2.3.4 (on the test copy)

- **A hunt plays once and stops on time.** After a hunt, the animation could keep playing after its turn and over later turns, because it started again whenever the scene changed size and on every turn of a shortcut. Now it plays once for its own turn. During a shortcut, meals show only their end, and a hunt already playing stops at once. This is the same for every hunter.

## 2.3.3 (on the test copy)

- **The fast-forward summary says hunger plainly.** It now reads "You ate Food +12. Hunger costs -8 food every turn." instead of "Hunger takes Food -8 a turn."

## 2.3.2 (on the test copy)

- **"Pick your food."** The food menu no longer says "What to eat? Hunger takes Food -8 a turn." It now says "Pick your food." and how to go back.
- **The map shows where you can go with gold arrow paths.** Each trail from your place to a place you can move to is a gold path with arrows pointing there. A place you know has scant food (or no prey, for a hunter) is dimmed. The food pips on the name plates and the white "can go" ring are gone, since each place's description already says what there is to eat. The key under the map says "Can go" and "Scant food" or "No prey".
- **Hunters go to their prey.** When a hunter eats, the prey now stands at the right edge of the scene. You pounce out to it (a hawk dives down), eat it there in bites, then walk back to your spot. On a miss, the prey bolts off the edge and you come back. This is the same for every hunter. Plants still come to your mouth as before.

## 2.3.1 (on the test copy)

- **Your signature shows on screen when it works.** Before, it only said so in the log, so a Burrow Dash that worked left nothing on screen. Now a gold note with your animal and the signature's name says what it did ("Burrow Dash: You drop into a burrow. No hunter finds you next turn."). It sits on the result card when the turn has one, and otherwise at the top of the scene for a few seconds. It also gets its own gold line in the feed and a short chime, and the one-tap summary card says which signature worked and on how many turns. This is the same for all nine signatures.

## 2.3.0 (on the test copy)

- **Every meal is a named food with its costs.** "Make do with scraps", "Take a quick bite" and "Eat anything" are gone for plant eaters. Each animal eats things that fit it, the place and the season: a mouse digs for earthworms by the river, eats bilberries on the heath and its seed store in winter; a deer nibbles herbs in spring, rose hips in autumn and ivy in a winter wood; a moose wades for water plants; a dormouse awake in winter finds ivy berries. Every place has two or more foods, one of them cheap (Energy 3 or less), and a bigger meal still costs more Energy.
- **Fish.** The hawk snatches fish from the shallows and the tiger swipes them onto the bank, by the river in spring to autumn. A hawk can also pick at a carcass. A starving hunter can tear at an old carcass where Eat anything was.
- **You see what you eat.** The food appears by your mouth and goes in a few bites, with crumbs. A hunt's prey runs in and is caught, or runs off; a big kill leaves a few dark red pixels on the ground until the next turn. Tap to skip it; with reduced motion it shows only the end.
- **Meals sound like the food.** Seeds and nuts crack, leaves are chewed, berries burst, worms wriggle, fish splash and meat is torn.
- A saved life that was about to eat scraps eats the cheapest named food there instead.
- **Feedback and Sound are easy to read.** On the title screen they are now chips above the art instead of faint text.
- **A new map: a pixel-art tile map.** The Map sheet is now an upright picture that fills a phone: meadow grass, birch and pine woods, the river with its ford and reeds, the ridge's peaks and the glen, changing with each season. Each place has a dot for its danger (green safe, yellow wary, red dangerous, grey not known), a white ring when you can move there, and a name plate with pips for how much there is to eat (here, and next door from Sight 2), plus the goal star, the winter snowflake and a mouse's nest. Your animal stands on your place, and places you have not seen are under cloud. A key under the map explains the marks. The small map on the scene shows the land around you and the places one move away. Classic view keeps the old map.

## 2.2.4 (not released yet)

- **Gene Points stop at a cap.** Each species holds at most half of what raising every stat to its cap would cost: 6 Gene Points, 5 for the mayfly. Points earned past that are lost, and the life summary says so. No number of saved-up lives can buy a life with every stat maxed any more. A save holding more is brought down to the cap. The species screen shows "4/6 Gene Points".
- The log names a meal once: "Gnaw roots and bark: You eat well." instead of "Gnaw roots and bark: Gnaw roots and bark: you eat well."

## 2.2.3 (not released yet)

- **Food cards are honest about each turn.** A food that one tap keeps eating reads "Food +10, Energy -2 each turn", and the food menu says what each turn's hunger takes ("Hunger takes Food -8 a turn"). A cut-short meal's card says what you ate in all ("You ate Food +10"), so Food +10 that shows as +2 is no longer a mystery. Costs carry their minus sign everywhere.
- **The quick bite is the least, and bigger meals cost more.** The quick bite and scraps give Food 6 for Energy 1 (were 9 for 2); Eat anything gives 6 (was 8). Richer meals cost more Energy: seed heads, clover (deer and hare), hazelnuts 6 (were 4 to 5); open grazing and willow browsing 5 (were 4). Poorer ones cost less: twigs (deer and hare) 2 (were 3), meadow grazing for a moose and scrub for a dormouse 3 (were 4).
- **Rest cards, reworded.** "3 turns. Only a threat stops it." and "5 turns. Needs more cover. Energy +40, Health +2 every turn. Slows food consumption."
- **Signatures say when they work.** Every signature now names itself in the log when it does something, such as "Burrow Dash: you drop into a burrow. No hunter finds you next turn." or "Scattered Young: a hunter passes close, but your leverets are hidden apart."
- **Your young get hungry.** With young to feed, now and then they call for you (about 1 turn in 20, never on a turn you fed them). It stops a meal you keep eating, so you can go and feed them.

## 2.2.2 (not released yet)

- **Rest cards say their turns once.** "1 turn · One turn." is now "1 turn · Energy +30, Health +1 (+2 fed, in cover)." A locked rest says why first, and rest and food cards are never cut off on a phone. The one-tap "eat again" card and "until weaned" cards no longer repeat their own name.

## 2.2.1 (not released yet)

- Every locked option now says only what it needs, never where you are now: "Needs 15 Energy", "Needs 40 Food", "Needs 8 Fat", "You need to mature, 3 turns away", "You need to recover, 2 turns away". The Goal sheet says how much more is needed ("Need 5 more Energy. Rest first.").
- Species locks: the text says only what opens the species (the meter shows how far along). Locked perks say "Needs level N".
- **A food you can't take says why, in full.** The reason now comes first on the button and is never cut off on a phone. The hawk's hare stoop says "Needs open ground" and names open ground next door, such as Windy Ridge.
- **Full means full.** When you are full, the food menu says food past 100 is wasted.
- **One line for a small find.** The log no longer prints it twice.

## 2.2.0 (not released yet)

- **Signature mutations.** Every species now has one mutation of its own beside Zigzag, Keen Nose and Thick Coat. It opens on your second life as that species, whether the first was a win or a death, and uses the same slots. Field Mouse: Burrow Dash. Deer: Sentinel. Hare: Scattered Young. Moose: Broad Antlers. Wolf: Rally Howl. Tiger: Ghost Stripes. Hawk: Razor Talons, which makes clashes with rival hawks easier to win. The hidden species have theirs too.
- **Lives you already played count.** Any species you have played before opens its signature straight away.
- **Where you see it.** The Mutations tab lists the signature first, locked with what it does until your second life. The first life as a species ends with a card naming it, and the species screen shows it once open. A short line in the log says when it works.
- **Tier II for each signature** comes after its own count, from 4 to 15, since some moments (a mayfly's dance, a moose's rut) are rare. The shared three still need 10.
- Saves move to version 8 and keep everything. Anonymous counts add two events, signature unlocked and signature picked.
- Dev and test copies only: "open all species" no longer opens the signatures too. The main menu has its own switch to open all signatures or lock them all again, so the locked card and the unlock can be tried on a save that has played everything.

## 2.1.0 (14 Dec 2026)

- **Choose what to eat.** The eat button (Forage, Graze, Browse or Hunt) now turns over like a flashcard to a short menu of up to four foods for where you are, the season and the weather: the everyday meal, a richer but riskier one, a small safe one, and sometimes a special find. Each line shows its Food, its Energy and how exposed it leaves you, and hunts show your odds when odds are on. Your last pick sits on top, and gets its own button beside the eat button by its name, such as Strip bark or Pounce on voles. Number keys pick from the menu and Esc goes back.
- **The hare eats everywhere it lives.** In the woods outside winter it can Nibble leaves and shoots, on the hills it can Graze at dusk, and on snowy grass it can Dig for grass under the snow. Before, those places left it only scraps and its droppings.
- **Every animal eats everywhere it lives.** A deer can Graze the riverbank, and paw through snow there too. A moose can Browse the upland shrubs on the hills, strip bark at the river and on the hills in winter, and paw through snow on the meadows. A dormouse can Forage the scrub for seeds and insects by the river and on the hills. Before, those places left them only scraps. The dormouse still finds nothing in winter: it should be asleep.
- **Plant eaters always have a second pick.** Where only one food is open, "Take a quick bite" gives a small meal for 2 Energy. Where the place is picked bare or nothing of yours grows, it is "Make do with scraps": a sign to move on.
- **Three ways to rest.** Rest flips open Nap (one turn), Rest (three turns, stops only for a threat) and each animal's own deep sleep (five turns), such as Curl up tight for the mouse and Long doze for the dormouse. Deep sleep needs cover and a full belly, heals more and restores more Energy, but leaves you easier to catch. Pausing a deep sleep wakes you a little groggy.
- **Weather that lasts.** A weather chip joins the top bar. Rain, mist, cold and snow now last a few turns and change what each food gives and costs; summer is warm and winter has frost. Tap the chip to read what it does.
- **Tap the scene.** The foods on the menu are drawn in the scene. Tap one to pick it and again to eat it. Tap your animal to open Rest, and tap a hunter to see what it is.
- **Rank and herd changes stand out.** Winning or losing a rank, or the herd losing a member, now stops on a card with the change in green or red, and the goal counter in the top bar glows as it changes. Playing on in one tap stops for it too.
- **All four meters in view.** Energy and Safety now sit on the scene beside Health and Food, so nothing that matters is hidden in the Status sheet. A bar turns amber under its warning line and red under the critical one.
- **Each goal stage gets its own moment.** The first time you finish part of your goal, such as reaching Sheltered Glen with the herd or raising a first litter, the card shows your whole goal as a checklist with that stage ticked. Each stage pops up once a life.
- **Lead warns you of danger.** When you can see danger on the next step to the Glen, or the wind or a stir in your sleep just told you of it, Lead and Follow flip over to a warning. Go on, or lead the herd round by a safer place, which also builds your rank progress. Below rank 1 the way round reads "Warn them and go round".
- **Only the leader leads.** Lead the herd and Settle the herd now show only once you are rank 1. Until then you Follow the herd toward the Glen.
- **Rising to leader is a little easier.** Following the herd toward the Glen now builds rank progress (+0.25 a step), and the lead doe's wits drop from 7 to 6, so challenging her is 8 points likelier to work (about 42% instead of 34% for a starting deer).
- **Time is short, the goal chip says so.** When a goal hangs on a season (the deer's winter, the moose's autumn rut, the hawk's nesting summer, the dormouse's winter sleep) and little time is left, the goal chip turns amber and shows the turns left, such as "Rank 3 · Winter: 4 left", and the Goal sheet says first what is still missing. A deer's goal counts at any point in winter.
- **Goal moments in one-tap runs.** A stage done while one tap plays turns for you, such as a litter weaned while nursing, now pops up on the summary card with the checklist and waits for you.
- **Bars under the scene.** The four bars sit in a strip under the pixel scene, so they never cover a small animal like the mouse.
- **The map moves to the middle left.** The small map on the scene now sits halfway up its left edge, above the foods on the ground, so it keeps clear of your animal and its tag.
- **Begin asks first.** With a life still going, Begin on the title screen asks "Your deer is still alive. Abandon it?" before a new life replaces it.
- **One tap keeps going** works with the menus: a food keeps going until you are full, the food runs out, a better one appears or the menu changes. Rest plays its three turns. It no longer stops for a harmless event just because you have not met it before; only a threat, a choice or a goal moment stops it.
- **Plainer wording** for several foods, rests and lines: Pick off a weak deer, Watch from a perch, Eat your droppings, Lie low in your hollow, and every food button and meal line starts with what you do, such as Chew twigs and bark or Pick berries.
- **Shorter, plainer text across the game.** About 100 of the wordiest lines are rewritten: log lines, event boxes, action hints, the Goal and Status sheets, tips, the species picker, the birth and build screens, the hidden species reveal, feedback and save messages. How to play now teaches how to play in short paragraphs, and mating text is gender neutral (Find a mate, Clash with a rival).
- How to play and the glossary cover the menus, rest lengths, weather and scene taps. Saves from 2.0.1 keep loading and start in the season's weather.

## 2.0.1 (14 Dec 2026)

- **Hidden species stay hidden.** Their unlock hints no longer name them or spell out how to find them. The mayfly's hint is now "No rest for the wicked." and the dormouse's is "Gluttony is a sin, but it's a satisfying one."
- **How to play** names a hidden species only once you have found it: its Species entry, the mayfly's 10-turn life and the Unlocking species line wait until then.
- **The hawk's unlock hint** names mice and hares, the animals that meet the most hawks.
- Each live release is now also uploaded to the itch.io page by itself.

## 2.0.0 (14 Dec 2026)

The first big release since Mayfly went public: everything from 1.14.4 to 1.18.0, as played on the test copy, with nothing else changed.

- **The Hawk**, the first animal that flies (1.18.0).
- **One tap keeps going** for every animal, with **⏸ Pause** on screen, and **Nurse until weaned** as an option of its own (1.17.0, 1.17.1).
- **A first-play tour**, **smoother motion**, and **anonymous play counts** with Google Analytics 4 on the website (1.16.0).
- **Fewer text boxes**: cards only for moments that need you, a log under the scene, short lines for things you have met before, and unlock hints on locked species (1.15.0).
- **A scroll arrow** inside the itch.io page for when swiping does nothing (1.14.4).

## 1.18.0 (14 Dec 2026)

- **A new species: the Hawk, the first animal that flies.** It unlocks when your codex's Hawk entry is full (spot, hide from and escape hawks as a mouse, hare or dormouse). A save whose Hawk entry is already full gets it straight away.
- **Fly.** A hawk's Travel reaches any place up to two paths away in one move, and costs less Energy than walking next door. The map and the Fly list show the places in reach.
- **Hunting from above.** Dive on small prey (Senses and Mobility, better on open ground), and Stoop on a hare for a big meal on open ground. **Soar on rising air** first: you see every hunter around, nothing on the ground can reach you, and your next dive is better aimed.
- **Its own dangers.** On the ground a fox can catch it. In the air, rival hawks and mobbing crows come for it. Taking to the air is its escape.
- **Its goal.** Nest high, in the forest or on the crags, in spring or summer, then feed the chicks five times until they fledge. Each feed shares your catch. A rival hawk may raid the nest while you are away. Feed the chicks until they fledge plays the feeds in one go.
- New art: the hawk flies over its shadow in the scene, and crows. How to play, the Goal sheet, the species screen's unlock hint and the play log all cover the hawk.
- Saves are now version 7, which adds the hawk.

## 1.17.1 (14 Dec 2026)

- **Nursing is your choice.** Nurse the litter (or Feed the leverets) plays one turn again. A new button beside it, **Nurse until weaned** (or **Feed the leverets until weaned**), plays all the nursing turns left in one go: three for a mouse, four for a hare. It still stops for a threat, a mate or another choice, lost Health, or Food or Energy dropping under 20. It shows only while two or more turns are left.
- One-tap repeat is checked for every animal: Rest, and each animal's way of eating (Forage, Graze, Browse or Hunt small prey), keep going from one tap for all eight species.
- The first-time tip names the buttons on screen that keep going, so it reads right for every animal.

## 1.17.0 (14 Dec 2026)

- **One tap keeps going.** Rest, Forage, Graze, Hunt and Nurse now carry on turn after turn from a single tap, so you no longer tap the same button again on turns where nothing happens. The separate ⏩ "a while" buttons are gone. Resting stops once Energy is back to about 60, eating once Food is full, and nursing once the young are weaned.
- **It stops only when something needs you:** a threat, a mate or another choice, a windfall worth a look, lost Health, or Food or Energy dropping under 20 (into the red). Energy running low while you eat, or Food while you rest, no longer stops it until it is critical.
- **Red asks once.** If you tap again while Food or Energy is already in the red, that is your choice: it keeps going until you next lose Health.
- **Pause.** While the turns go by, a ⏸ Pause button is always on screen (or press Esc or P). The turn going by finishes and nothing after it happens. Skip to the end, or Enter, still jumps to the summary.
- Turns go by faster in fast forward (under a second each, was 1.5 seconds), and the log under the scene fills in turn by turn as they pass.
- How to play and the first-time tip describe the new taps.

## 1.16.0 (14 Dec 2026)

- **A first-play tour.** The first time you reach the Play screen, a spotlight walks over each part of it with one short line: the scene, where and when, your goal, Status, Health and Food, the map, the event box and the log under the scene, your choices, the Log and help. Next and Back (or the arrow keys and Enter) move through it, Skip tour or Esc ends it, and it never shows again. Saves that have already lived a life skip it. Settings has **Show the Play screen tour again**.
- **Smoother motion.** Screens ease in instead of snapping. The scene fades from one picture to the next, and slides a little when you travel. The Health and Food bars glide to their new value, with a pale trace of what was lost that drains after it, and a bar that fills glows briefly. A new place name, turn number, event and goal step ease in, the action buttons arrive one after another, and sheets slide up and slide back down as they close. With reduced motion turned on in your device settings, all of this is off.
- **Anonymous play counts.** The website version counts plays with Google Analytics 4: a life starting, ending and resuming, species unlocks, the tour, and where a player leaves in the middle of a life. Each event carries the species, the turn, the place, how a life ended and the game version, and never a name. It sets no cookies, turns off Google signals and ad personalisation, sends nothing in the phone apps or when the browser asks not to be tracked, and Settings > Privacy has a switch to turn it off. Plays on the dev and test copies are marked with their stage and sent in debug mode, so they can be kept out of the live numbers. The privacy page and How to play describe it.
- Saves are now version 6, which adds the tour and the play-count switch.

## 1.15.0 (14 Dec 2026)

- **Fewer cards to tap through.** A routine turn no longer brings up a card. What you did, what changed and anything small that happened go in a short log under the scene: the last three lines, the newest brightest. The Health, Food and Energy bars show the change as a small +/- that fades. A card still comes, and waits for you, for a threat, a hurt, young born or weaned, and the end of a life.
- **Fast-forward runs until something needs you.** ⏩ Rest a while and Forage a while used to stop at any event, so most runs ended after a turn or two. They now keep going through small events (a scent on the wind, mist, a storm, a find of seeds, a far-off howl) and list them in the log. They stop for a predator, a mate, a carcass or windfall worth a look, a hurt, or a meter running low. In your first three lives they also stop for an event you have never met. A run that ends at its goal shows its summary briefly and goes by itself; an interrupted one still waits.
- **Full text the first time, one line after.** The first time you meet an event, its line says NEW and carries the whole description. After that it is a short line; tap any line to read all of it. The event box over the scene now shows only events that ask something of you. Every event you have met, with its text, is in a new **Field guide** at the bottom of the Turn log, kept on your device.
- **Unlock hints.** The species screen has a **Show unlock hints** button while any species is locked. It shows, on each locked species, what opens it (for example "Win as a mouse" for the hare, and clues for the two hidden ones). For now it is free; it is the one step a later version can tie to an optional ad.
- A card for Health lost to hunger or cold now says why ("You are starving. -2 Health.") in place of the routine "Time passes" line.
- How to play describes the log feed, the field guide and the new fast-forward stops. A new first-time tip explains the log.
- Player logs say for each turn whether it was shown as a card or a log line.
- A quiet turn with nothing going on adds no line of its own to the log.

## 1.14.4 (13 Dec 2026)

- **A scroll arrow for when swiping does nothing.** A player in Safari still could not scroll inside the itch.io page after 1.14.3. Inside the itch.io page a small round arrow now sits on the right edge, halfway down, whenever a screen runs past the bottom: tap it to page down, and at the end it points up. The first swipe, wheel or key that scrolls the screen hides it for the session, so players whose scrolling works see it at most once. It stays if a swipe ever scrolls nothing. During a life it appears only after a swipe has failed, so it never sits over the action buttons otherwise.
- **Feedback and Send log without scrolling.** The main menu has a Feedback link at its top left, and the Feedback screen keeps Back to the game and Send log pinned to its top, with the result of sending shown there too.
- **Logs say how the game was shown.** A sent log and the feedback note now carry one line on the frame: its size, how tall the screen was, whether a swipe ever scrolled it, how many swipes or wheel turns moved nothing and how often the arrow was used. Nothing new leaves the device unless you send it.
- A stray bracket in the styles dropped one rule, so a greyed-out action alone on the last row of the dock now keeps its hint to one line, as intended.

## 1.14.3 (13 Dec 2026)

- **Swipes that start on a button scroll the game too.** In Reddit's browser on iPhone a swipe only scrolled when it began on the scene; one that began on a button or the event card did nothing. In the itch.io page the play screen now scrolls as one piece, so a swipe from anywhere moves it.
- **Nothing hides under an app's own browser bars.** Apps such as Reddit lay the page under their floating top bar and put a sheet over the bottom, which hid the Menu button, the top of the event card and the bottom of long screens. Inside such an app the game now starts below the top bar and stops short of the bottom edge. Safari, Chrome and the game's own site are unchanged.

## 1.14.2 (13 Dec 2026)

- **Done and Back stay in reach on a phone.** On the Gene Points screen the Back and Done (or Be born) buttons now stay pinned to the bottom of the screen while the stats and mutations scroll under them. Before this, on a phone the buttons sat below the bottom edge, and inside the itch.io page, which does not let a game scroll, they could not be reached at all.
- **The game scrolls itself inside the itch.io page.** When Mayfly runs in another page's frame, its own screens scroll, so any long screen (the species list, the end screen, How to play, Send feedback) can be scrolled to its last button. This also holds in the in-app browsers of apps such as Reddit on iPhone, which measure the screen differently from Safari. On its own site it scrolls as before.
- **Each new screen opens at its top**, not partway down where the last screen was scrolled to.

## 1.14.1 (13 Dec 2026)

- **A level-up on the end screen now shows as a full bar.** When a life lifted mastery or the account to a new level, the bar showed only the progress into the new level, so a Wolf life worth exactly 30 mastery (level 1 starts at 30) drew an empty bar. The bar now fills for the level you just finished, and a line under it says "Level 1 reached. 0 of 50 toward level 2." At the top mastery level it says that level is the highest.
- **Time survived names the turns it counts.** The row now reads, for example, "Time survived (30 turns)" next to 40. It is XP, not turns: a season gives 8 points, which is 4 for every 3 turns since seasons became 6 turns long.

## 1.14.0 (13 Dec 2026)

- **Tap the goal to see what stands between you and winning.** The goal pill in the top bar now opens a Goal sheet for every species: the whole goal in plain words, each stage with a tick for done and an arrow for where you are, and **What is stopping you now**, read from this turn: too young, too hungry or tired, the wrong place or season, a rival too strong, a cooldown, or a threat that comes first. When nothing is in the way it says what to tap. When the goal can no longer be reached in this life, it says so. The Status sheet keeps the goal line and adds a **Goal details** link.
- **See the young you raise.** When a mouse's pups or a hare's leverets are born, the card shows them and stays until you tap it. Weaning pups gets its own card. A tiger's matings, a mayfly's eggs on the river and a moose's rut win show what comes of them too. The end screen lists every litter and the total, such as "You raised 2 litters, 9 young." Litter sizes for the tiger, mayfly and moose are for show and never change the dice.

## 1.13.4 (13 Dec 2026)

- **The Tiger marks one place as its territory, then mates three times there.** A tiger no longer starts with its birth place as territory; once grown, it marks any one place, and that is its territory. Finding a mate works as in 1.13.3: a tigress answers a little under half the time. The goal line, the first card and How to play say so. In 300 test lives the Tiger wins about 55% of the time, next to the Hare's 56%.

## 1.13.3 (13 Dec 2026)

- **The Tiger has a new goal: hold a territory, then mate three times in it.** Its birth place is still its own, and it now marks just one more place to hold a territory, in place of two. Then it calls for a mate there three times. A tigress answers a little under half the time: a mating costs 10 Energy and two turns pass before another comes by, and an unanswered call costs 6 Energy. Dens and cubs are gone; a den in a saved tiger life counts as one mating. The goal line, the first card and How to play say so. In 300 test lives the Tiger wins about 55% of the time (53% in 1.13.2), next to the Hare's 56%.

## 1.13.2 (13 Dec 2026)

- **A tiger's birth place is already its own.** It starts with 1 of its 3 territory places marked, so it marks two more before it can make a den. Before this, a tiger often had its territory only around turn 22 of 34 and grew old before raising cubs. The goal line, the first card and How to play say so. Its life length is unchanged. In 300 test lives the Tiger now wins about 53% of the time, up from 35%.

## 1.13.1 (13 Dec 2026)

- **The Amur Tiger is now just the Tiger**, on the species screen, unlock cards, Account and perks, the codex and the page description.

## 1.13.0 (13 Dec 2026)

- **The game is now called Mayfly.** The title screen, the page and tab title, the installed app's name, the version line, feedback and crash report emails, How to play and the privacy page all say Mayfly. The species inside the game, including the hidden mayfly, are unchanged, and play logs keep their old first line so the log server still reads them.

## 1.12.5 (12 Dec 2026)

- **The hidden species stay hidden on the Account screen.** Account and perks listed the mayfly and the dormouse by name to a brand-new player. Until you find one, it now shows as "???: a hidden species, found by how you play", the same as on the species screen.
- **Credits and the privacy page name Mayfly** as the maker, in How to play's Credits and at the top of the privacy page.

## 1.12.4 (12 Dec 2026)

- **Feedback and the privacy page now go to mayflyspecies@gmail.com**, the game's own address, in place of a personal one. The Send feedback email, the log hand-off lines and the privacy page's Contact all use it.

## 1.12.3 (12 Dec 2026)

- **Fixed a crash with sound on** when a swallow or trout came for a mayfly, or a rival tiger came for a tiger. These three hunters, new in 1.12.0, had no arrival sound, and asking for a missing sound broke the game. Each now has its own sound: a swallow's quick chirps, a trout's splash, a tiger's low growl.
- A missing sound can no longer break play: it stays silent. Each hunter's sound is now listed in one table that the typecheck holds to every predator, and a new test plays every species and checks each sound a turn asks for exists. Jsdom tests have no audio, which is why the earlier tests missed it.

## 1.12.2 (12 Dec 2026)

- **The test copy's "open all species" switch is on the main menu**, under Begin. In 1.12.1 it was only on the species screen, which a fresh save never reaches, because the first life always starts as a mouse. Tapping it opens all eight and goes to the species screen. Once all eight are open, Begin goes to the species screen even before your first life. Still dev and test only.
- Tests: a new UI test plays the test copy as a fresh player (switch, species screen, pick a tiger), and the main UI test checks the live game never shows the switch.

## 1.12.1 (12 Dec 2026)

- **Test copy only: open all species.** On the dev and test copies, the species screen has a button at the bottom that opens all eight species at once (the hidden two count as found), each with its starting Gene Points, so every species can be tried without earning its unlock. Wins, mastery and the codex stay as they were. The live game and the phone apps never show it: the button is left out of a live build, and `npm run build` fails if it ever gets in (`scripts/prodcheck.mjs`).

## 1.12.0 (12 Dec 2026)

Eight playable species before the beta: four wild animals, two predators and two hidden species. Mouse and deer stay open from the start; every other species unlocks.

- **Hare** (wild animal). Unlocks with a win as a mouse. Fast and fragile. Win by raising one litter of leverets and living a full year (24 turns). Hares have their young anywhere, even in the open, and the leverets lie hidden while you travel, but a hawk or fox at their place may find one. Come back to feed them 4 times. Lying flat in your form is best in winter (+2) and worst in spring (-1).
- **Moose** (wild animal). Unlocks at Deer mastery level 2. Huge, strong and slow: each move costs 2 more Energy, and it eats a lot. Win the autumn rut by beating two rival bulls (Strength 9, then 11) in one autumn; the count starts again each year. Stand and kick sends a lone wolf away, and each extra wolf makes it harder. At the river it can swim to escape (Stamina against the wolves' speed).
- **Tiger** (predator). Unlocks with a win as a wolf. Win by marking three places as your territory, then raising cubs in a den in one of them. Stalk deer uses Senses, Strength and cover. Feeding cubs costs Food as well as Energy. Rival tigers come to test a tiger with territory; giving way loses a marked place.
- **Mayfly** (hidden, now playable). One day of life: Morning, Afternoon, Dusk, Nightfall, shown where the season usually is. It never eats. From dusk the swarm rises over the river: Dance in the swarm to find a mate, then lay your eggs on the water to win. Swallows and trout hunt the swarm.
- **Dormouse** (hidden, now playable). Eat past full to store Fat. In autumn or winter, under thick cover, hibernate: the sleep to spring burns 5 Fat a turn, so too little Fat means it never wakes, and in thinner cover a fox may dig it out. Wake in spring to win.
- **Finding a hidden species makes it playable** at once, with its own Gene Points. Saves that already found one can play it now.
- **The species screen** is grouped into Wild animals, Predators and Hidden species. Each locked species shows what opens it and how close you are. Unfound hidden species show as a dark card.
- **Old saves** that already met an unlock (a mouse win, Deer mastery 2, a wolf win) get that species straight away. Save version 5.
- **Home areas stay per species** (each species is born in its own places), ready for the planned species ranges.
- Pixel art for the hare, moose, tiger, swallow and trout. Name ideas for each new species. How to play has a new Species section.
- Tests: the sim snapshot adds the five new species (bot win rates: hare 56%, moose 44%, tiger 35%, mayfly 65%, dormouse 53%). The mouse, deer and wolf lines are unchanged. New core checks for each species' rules, the unlocks and old saves.

## 1.11.0 (12 Dec 2026)

Fixes from a 1.10.0 playthrough log, and logs that keep the game's workings private.

- **Unexplained healing, explained.** An animal that is well fed (Food 60 or more) heals 1 Health every few turns. This always happened, but silently, so a turn could show Health +1 with no cause. The turn now says "Well fed, you heal a little. Health +1." Resting now reports the Energy and Health it actually gave.
- **Any hunter nearby can attack.** A threat can only come from a hunter at your place, and the more of them there are, the likelier it is. Wolf packs now hunt mice too ("Wolves Passing Through"), so a mouse sharing a place with wolves is no longer safe from them. Foxes always could attack; a fox present for a few turns without striking was chance. Mice win a little less often (sim snapshot updated: mouse 26% to 23%, deer 22% to 25%).
- **Nesting energy is explained.** Building a nest costs 10 Energy and each turn of nursing costs 3. The nest button's hint, the result and each nursing turn now say so.
- **Forage words match the find.** "You eat well", "A fair meal" or "Slim pickings" now follow how much you actually found, so a poor roll at a rich place no longer reads the same as a good one. "You search a long while" still marks a place nearly stripped (it costs more Energy), and a bare place says "Only scraps are left".
- **A nudge before Energy runs out.** When Energy drops to 20 or below the turn says "Energy is getting low", and near 10 "Energy is nearly gone", before running on empty starts costing Health.
- **Food sums are true.** Eating when nearly full says what you really gained, with "(full)" when you hit the top.
- **A glutton finds something.** Eat far past full three times in one life and a second hidden species turns up in your Codex.
- **Log wording.** "1 turn to wean", "1 turn on empty" and "1 pup scatters". A ⏩ shortcut logs "Rest a while, turn 2" and ends with "1 turn played. Stopped early: ..." instead of "turn 1 of 1".
- **Private logs.** Each life's log now has two parts. The story is plain: where you were, your meters, what you faced, chose and got. The detail (dice rolls and odds, event ids, actions on offer, where every hunter was) and the buttons you tapped are sealed on the device with the game server's public key, so only the developer's `/logs` page can read them. Logs from older versions are sealed whole. Send log, Share log and Copy log carry both parts; `/logs` opens the sealed part, and can open a log pasted from an email.
- Tests: two screen tests now start from a mouse with no hunters about, and the map travel test no longer trips on places named with "(cover, a mouse can nest)".

## 1.10.0 (12 Dec 2026)

The mouse's nesting rule is taught up front. A playtester lived a whole mouse life without ever nesting: nothing said that mice nest only under cover, and about 4 in 10 mice are born on open ground (Open Meadow or Shallow Ford), where the nest button just said "Too open". The rules are unchanged (the sim snapshot is unchanged).

- **The goal says it.** The mouse's goal now reads "Raise two litters to weaning. Mice nest only under cover." on the species card, the prep screen and in the Status sheet.
- **Growing up says it.** When a mouse grows up, a tip explains that it can nest, but only where there is cover to hide the pups, and names the place next door with cover. The turn's result says the same every life.
- **The ⏩ shortcut stops when a mouse grows up,** with that line on its card, so the moment is never skipped.
- **The nest button says what is missing.** On open ground it reads "Needs cover · Clover Field is next door" (or wherever is closest) instead of "Too open to nest here".
- **The travel list shows where you can nest.** For a mouse, each place says "Cover: can nest" or "Open: no nest".
- **Nest marks on the map.** For a mouse, every known place with cover carries a small nest with two eggs, on the corner map and in the Map sheet.
- **How to play** has a new "Nesting (mouse)" entry, and the Cover and Markers entries mention nesting.

## 1.9.2 (12 Dec 2026)

Groundwork for the App Store and Google Play betas. Nothing changes in play (the sim snapshot is unchanged).

- **Phone apps.** The repo now builds iPhone and Android apps with Capacitor 8 (`ios/`, `android/`, `capacitor.config.ts`). The apps carry the whole game inside them, so they work offline and never load the website. iPhone only, portrait only. See "Phone apps" in the README.
- **Saves are kept safe in the apps.** Phones can clear a web view's storage when space runs low, so in the apps every save is also copied to native storage and put back at launch if it went missing. The website saves exactly as before.
- **The Mayfly buzz works on iPhone.** The apps use native haptics; iPhone browsers ignore the web vibration call.
- **A privacy policy.** It lives at /privacy on the game's site, and the title screen links to it. It covers Send log: what a sent log holds, that the server keeps it for 90 days, and the scrambled network address kept only for the hourly limit. How to play gives the short version under Saves.
- **Send log works from the apps.** The apps run from their own local address, so they send logs to the hosted game's server, as 1.9.1 already allows.

## 1.9.1 (11 Dec 2026)

Send log now sends the log in one tap, straight to the game's own server.

- **One tap to send.** On the feedback screen, Send log uploads the life you picked (with anything you typed as feedback on top) to the game's server and shows a short reference code like K7Q-4MX, with Copy code. The life in the list then shows "sent" and its code, so you can quote it.
- **The other ways stay.** If you are offline, the server is busy or the upload fails, the game says so and Share log (your share sheet, or save and copy for an email) and Copy log are right there.
- **What the server keeps.** Only the log and its species, version, turn count, ending and the first words of your note. It is deleted after 90 days. Your network address is not stored: a scrambled form of it is kept for an hour or two, only to stop one device sending more than 10 logs an hour. The whole server takes at most 300 logs a day and keeps at most 5,000.
- **For the developer.** The Worker now runs code: `POST /api/log` takes a log, and a private page at `/logs` lists and shows them, behind the `LOG_ADMIN_KEY` secret (see README). The logs live in one Durable Object, so there is nothing to create in the dashboard.
- The offline cache never stores the log service or the reader page.

## 1.9.0 (11 Dec 2026)

A play log you can send with your feedback, so a strange life can be traced turn by turn.

- **A detailed log of every life, kept on your device.** Each turn records where you were, your meters and goal before and after, the event you faced, every action on offer and why any were greyed out, what you chose (and whether the ⏩ shortcut played it), every dice roll with its odds (contests, the event drawn for the next turn, waking while resting, herd-mates lost, forage yield), what happened, Health lost to the world, where the predators were, and how the life ended. The ⏩ shortcut also logs why it stopped. The log's header has the game version, the rules version, your stats, mutations, birth roll, settings and browser type.
- **Send log on the feedback screen.** Send feedback now has a "Send a life's log" part: pick one of your last 5 lives and press Send log. On phones it opens your share sheet with the log as a text file (or as text where files can't be shared), so you choose the app and the recipient. Where there's no share sheet, the log is saved as a file and copied, with an Open email button. Copy log copies it; Clear logs deletes them. Anything you typed as feedback goes at the top of the log.
- **Nothing is sent on its own.** The log never leaves the device unless you press Send log or Copy log. It holds no personal data beyond the name you gave your animal and your browser type. Only the last 5 lives are kept, and Erase save deletes the logs too.
- A life begun before 1.9 starts its log at the next turn, with the earlier story lines.
- Rolls are noted as they happen without changing them: the sim snapshot is unchanged.

## 1.8.0 (11 Dec 2026)

Changes from the first playtest: a Food bar that reads at a glance, fewer turns where nothing happens, and a way to rest or eat for a while without tapping through every turn.

- **Food instead of Hunger.** The Hunger bar is now a Food bar. It is full when your animal is well fed and drains a little every turn, the same way Health and Energy read. It is green when fed, amber when hungry (below 30) and red and blinking when starving (below 15). The acorn beside it empties as your animal gets hungrier. The turn log, the cards, the prep screen's upkeep and the guide all say Food now ("Food +8", "Food used each turn").
- **Livelier quiet turns.** After a turn where nothing happens, something small becomes much more likely: a scent on the wind (a predator nearby, or deer for a wolf), a small find of food, or a morning mist that makes a place feel safer. Quiet turns used to be about half of all turns; now they are about a third, and three quiet turns in a row are rare.
- **Shorter seasons and lives.** A season is 6 turns instead of 8. Lives are about a quarter shorter: a mouse lives up to 24 turns, a deer and a wolf up to 30. Growing up, becoming an elder and the goals are retuned to fit, so the year still turns at the same feel: a mouse grows up at turn 5 and weans a litter in 3 turns, a deer can lead from turn 6, and the herd and pack moves pay off a little faster.
- **⏩ Rest a while, Forage a while.** Rest, Forage, Graze and Hunt small prey have a ⏩ button beside them when the meter they fill (Energy or Food) is below 60. It repeats that action turn after turn until the meter is back to about 60, not full, so you can get on with the next decision. It stops early the moment anything happens: a threat, any event, lost Health, a lost herd-mate or pup, another meter dropping into a warning, or no progress two turns running. A threat is never answered for you; the turn it appears, the choice is yours. It does at most 10 turns.
- **No ⏩ when it isn't worth it.** The ⏩ is hidden when one turn would get the meter there, when Health is low, and when the action itself would push another meter into a warning (so it can no longer graze a tired deer into exhaustion).
- **One ⏩ when Food and Energy are both low.** Only the more urgent need gets the ⏩: whichever would start costing Health sooner, and Food when Energy isn't about to run out, since starving costs Health straight away. The other action is still there as a single turn, and the ⏩'s hint says which need comes first.
- **Time going by in fast forward.** While the shortcut plays, each turn takes a second and a half: the sun rises from behind the hills, climbs in a round arc and sets on the other side (the moon every other turn) while the light warms at dawn and dusk, wind streaks past carrying snow, autumn leaves, forest leaves, petals, grass, river seeds or highland dust depending on the place and season, and a gust of wind sounds with each turn. A "⏩ Turn 2 of 4" badge counts the turns, the turn counter rolls up and the bars glide. Then one card says how many turns passed and what changed ("Energy 18 to 61, Food 70 to 52."). Enter or Skip jumps to the end. With reduced motion it goes straight to the card.
- **A clear warning when it is cut short.** If something stops the shortcut early, the card reads "⚠ Interrupted after 2 turns" with the reason in bold, the stage flashes red for danger (a threat, a hurt, a loss, a meter in trouble) or amber for anything else, the card shakes, and an alarm sounds (a bright two-note chime for a harmless stop), followed at once by the predator's cry if one arrived.
- **A mouse is told when and where it can nest.** The turn a mouse grows up, the log says it can find a mate and nest now, and whether this place has cover or which place next door does. Moving into a place with cover says there is cover for a nest. A calling mate now only calls a grown mouse with no nest, and on open ground it calls from the place with cover next door, so you know where to go. In tests, about 4 in 10 mice are born on open ground (Open Meadow or Shallow Ford), where nesting has never been possible, and a mouse that stays there all its life never nests.
- **Why a mouse can't nest.** A greyed-out "Find a mate and nest" now says why and what to do: "Too open to nest here" names the places next door with cover, and growing up, Food and Energy each say the number needed.
- **The deer's goal fits.** The deer's "Rank 3 · Herd 7/8" counter stacks on two short lines in the top bar so it is no longer cut off, and tapping the goal counter opens the Status sheet with the whole goal.
- **Caught resting.** A threat that arrives on a turn you rested may catch you asleep. Your Senses and the cover around you, against the hunter's senses, decide whether you wake in time (from 10% to 95%). Awake, you have every choice as usual. Caught asleep, you cannot bolt, and hiding, fighting and warning are 2 points harder. Keen Nose always wakes you.
- **Saves.** A life in progress from 1.7 or earlier is moved onto the new calendar once when it loads: its start season keeps its place, and its age is scaled to the shorter life (an old animal is never ended by the move). Accounts are unchanged.
- The sim snapshot changes on purpose. Over 300 lives each: mouse win 21% to 26% (it no longer starves late in a long life), deer win 21% to 22%, wolf win 41% to 34%. Lives are about a quarter shorter (mouse 30 to 23 turns, deer 36 to 27, wolf 35 to 28). XP per life stays about the same, since the survival part of XP now counts seasons rather than turns.

## 1.7.0 (11 Dec 2026)

Species gets its own pixel-art look from the first screen to the last.

- **A new app icon.** A pixel deer standing in a spring meadow under a big sun, drawn from the game's own sprites. It's used for the browser tab, the home screen on iPhone and Android, and the installed app (with a safe-zone version for round Android icons).
- **A pixel title screen.** The main menu opens on a spring meadow with a mouse, a deer and a wolf gently bobbing, under a pixel "SPECIES" logo.
- **Pixel headings.** Screen titles (the menu, Choose a species, Settings, Codex, Account, How to play, Send feedback, each species' page, the ending screen and the big flash titles) use the game's own blocky pixel font. Screen readers still read the plain words.
- **Animals you can see in the picker.** Each species card shows its sprite. Species you have not unlocked yet show as a dark silhouette with "???", so you can see the shape of what's coming. The species page heading shows the animal too.
- **A proper new-species moment.** When you unlock a species, its sprite pops in large on the celebration screen.
- **Meter icons.** Health, Hunger and Energy have small pixel icons (a heart, an acorn and a lightning bolt) on the life screen and in the scene bar.
- **Ending pictures.** The results screen opens with a picture for how the life ended: a dusk scene with a small stone and flowers for a death, a sunset for a long life ended by old age, and a golden sky with sparkles for a win.
- Animations stay still when your device asks for reduced motion. No game rules changed (the sim snapshot is unchanged), and saves are untouched.

## 1.6.1 (11 Dec 2026)

The map is now a little illustrated map.

- **Each place looks like what it is.** Every place owns the land around it, painted in its own terrain: grass and flowers on the Open Meadow, clover in the Clover Field, pale birches at Birch Edge, dark pines in the Deep Pines, a river running past the Shallow Ford with stepping stones, reeds along the Reed Bank, bare rock and snowy peaks on Windy Ridge, and a green hollow among the hills at the Sheltered Glen.
- **It follows the seasons.** The land wears the same colours as the scene: gold and orange in autumn, and snow, white treetops and an icy river in winter.
- **Easier to read.** Trails are drawn as sandy paths, and the ones from where you stand light up in yellow. Names have a dark outline so they stand out on any ground. Where you are is a larger marker with your animal on it and a gently glowing ring. A small compass sits in the corner of the full map.
- **Clouds for what you have not seen.** Places you have not visited and cannot see yet are under cloud, and clear as you explore.

## 1.6.0 (11 Dec 2026)

Species has sound.

- **Sound effects for what you do and what happens.** Every button gives a soft click. Each action has its own sound: crunching when you forage or graze, footsteps when you travel, a sigh when you rest, a lullaby when you nurse, a howl, a clash when you fight or challenge, a dash when you bolt. Results answer back: a quick rising run when you escape, a hit when you are hurt, a jingle when a litter is weaned or you rise in rank, and endings of their own for death, victory and old age.
- **Arrivals you can hear.** When the next turn shows, a new predator announces itself (a hawk's screech, a fox's yip, a wolf pack's howl, a rival's growl), and so do rain, a cold wind, sickness, a mate's call, a windfall, a new season and growing up. A heartbeat warns you when Health falls to a fifth or Energy runs out.
- **Music and the sound of each place.** The menus have a calm looping tune. During a life each place has its own background: a breeze and birds in the meadow and forest, water at the river, wind on the highlands, and only wind in winter.
- **Big moments.** Being born, a new species, a level up and the Mayfly reveal each have their own sound.
- **Switches.** Settings has **Sound effects** and **Music and nature sounds**, both on to start. The main menu has a **Sound on / Sound off** toggle in its corner that turns both off or on at once.
- **Polite on phones.** Nothing plays until your first tap. On iPhone the game follows the silent switch and plays alongside your own music instead of stopping it. Sound stops while the game is in the background.
- All sound is made live in the game by the browser's audio engine, so there are no sound files to download and no licences. No game rules changed (the sim snapshot is unchanged). Saves gain the two sound settings and keep everything else.

## 1.5.0 (11 Dec 2026)

Finding the mayfly feels like a find, and running on empty now hurts.

- **A celebration for hidden species.** The life that first finds the mayfly now ends on a full-screen moment before its results: a glowing pixel mayfly rises through a slow swarm of lights, with its name in gold and a line on how your animal found it. Phones that allow it give a short buzz. It plays once, and with reduced motion turned on it shows without moving. The results screen still notes the find, and a life that also unlocks a species shows that next.
- **Exhaustion costs Health.** Every turn you begin with no Energy now costs Health: 1 the first turn, 2 the next, then 3, and so on, until you rest or get Energy back. It can kill ("You collapsed from exhaustion."). In return, an animal with no Energy can still forage, graze or hunt small prey instead of being forced to rest; travelling, bolting, fighting and hunting deer still need Energy. The Status button says **Exhausted** at 0 Energy and the Status sheet gives the Health that the next turn will cost.
- **Balance.** In the test bot's 300 lives per species, deaths rise by a point or two for the mouse and the wolf and by four for the deer, from collapses when the bot lets Energy run out.

## 1.4.0 (11 Dec 2026)

Every life gets a name, and a new way to find the mayfly.

- **Name your animal.** The birth screen now asks you to name your mouse, deer or wolf before **Into the wild** opens. Type any name up to 14 letters, in any script, or tap **Suggest** for one that suits the animal. Enter starts the life. The name floats over your animal in the scene instead of "You", and the Status sheet and the end-of-life screen use it too ("Pip lived 18 turns."). Lives saved before this update carry on as "You".
- **A new mayfly rule.** The hidden mayfly is now revealed by any life that ends without a single Rest turn, whether it ends in victory, old age or death. Dying young three times no longer reveals it, though those deaths are still counted. A life already under way when you update can't count, because its rests weren't recorded. If you have already found the mayfly, it stays found.

## 1.3.2 (11 Dec 2026)

The result screen fits too.

- **No empty panel under a result.** While a result card is up, the actions panel holds only the Continue button and shrinks to fit it. Before, it kept the height of the actions it replaced, which after a threat turn left a large empty panel above Continue. The scene takes the room instead.
- **The result card sits at the top of the scene.** On a tall screen it lands in the sky, so the picture and the Health and Hunger bars stay in view while you read it.
- **A real sky instead of a flat band.** On a tall phone screen the scene now draws more sky above the picture, deepening toward the top, with clouds and a few birds (snow in winter). It is measured again when the phone turns, so the scene always fills its space and the picture stays on the ground.
- **The card's numbers agree with its chips.** A foraging card said "You eat well. Hunger -22, Energy -5." beside chips of Hunger -16 and Energy -9, because the line counted only the meal and the chips count the whole turn. The card now shows just "You eat well." and leaves the numbers to the chips. The Turn log still has both. Foraging's log line now puts its numbers last ("You eat well (a windfall!). Hunger -40, Energy -5."). No game rules changed (the sim snapshot is unchanged).

## 1.3.1 (11 Dec 2026)

Two fixes to the 1.3.0 Play screen, found on an iPhone.

- **No more empty gap under the event.** On tall screens the scene now uses the spare height: the sky grows above the picture, and the corner map stays on the picture's top corner. Before, a large empty dark area opened between the event and the actions.
- **Button text stays inside its button after turning the phone.** iOS Safari enlarged the text when the phone turned to landscape and could leave it enlarged when it turned back, so a long action like "Nurse the litter (4 turns to wean)" spilled out of its button. The page now tells iOS not to resize its text.

## 1.3.0 (11 Dec 2026)

Everything important each turn fits on one screen. 1.2.0 stopped the page scrolling, but the Play screen still felt busy, so the details now open only when you ask for them. No game rules changed (the sim snapshot is unchanged), and saves are unchanged.

- **A new top bar.** Menu, the place with season and turn under it, a goal counter, a Status button, and ?. The goal counter shows your progress in a few characters: "Litters 1/2" for the mouse, "Rank 3 · Herd 7/8" for the deer, "Rank 4/6" for the wolf.
- **The Status button warns you.** It names the most urgent meter that needs attention: **Hurt** (Health at a third of its maximum or less), **Hungry** (Hunger above 70), **Tired** (Energy below 25) or **Exposed** (Safety below 30). Amber is a warning. Red and pulsing is critical: Health at a fifth, Hunger above 85, Energy below 10, Safety below 15. "+1" or more means other meters need attention too. Tap it for the Status sheet: what each warning asks of you, the four meter bars, your life stage, the six stats and the goal.
- **The scene carries the essentials.** Health and Hunger are thin bars on the ground of the scene. A small map sits in its top-left corner, with a dot when a neighbouring place is wary or dangerous. Name tags ("You", and the threat) sit just above the animals.
- **Results land on the scene.** After an action, a short card appears over the scene: a title, one line on what happened, and chips for how Health, Hunger, Energy and your herd changed. **Details** on the card opens the Turn log. Quiet results fade by themselves. A hurt, a threat, a death or a win waits for a tap, Enter, or the **Continue** button that takes the place of the actions while the card is up. Number keys still skip a calm card.
- **Big action buttons, fewer words.** The actions stay at the bottom. On a calm turn the hints are hidden: tap an action's ⓘ to read its hint in the line above the buttons. During a threat every button shows its odds, or the stat it tests, as before. A greyed-out action always says why.
- **Sheets replace the Log and Map tabs.** The Status button, the corner map and the **Log** button above the actions each open a sheet over the screen: **Status**, **Map** (sight tier, food here, the full map and your neighbours; tap a neighbouring place to travel) and **Turn log**. Opening a sheet clears the result card first, so a sheet always shows the newest turn. Esc or ✕ closes a sheet.

## 1.2.0 (17 Nov 2026)

Far less scrolling. No game rules changed (the sim snapshot is unchanged).

- **The Play screen fits one screen.** The page no longer scrolls during a life. Measured on a 390 by 700 phone it was 1.9 to 2.6 screens tall; it is now exactly one.
  - The Turn log and the map share one area as **Log** and **Map** tabs. The Map tab shows a dot when a neighbouring place is wary or dangerous.
  - One header row: Menu button, place name, season and turn, Guide button. The place's description moved to a tooltip.
  - The four meters sit two across; the life stage moved next to the stats; the goal is capped at two lines.
  - The pixel scene's height follows the screen's height; action hints are capped at two lines (three on tall screens).
  - The page footer and the two buttons under the actions are gone from this screen.
  - On very short screens (about 640 px tall and under) the busiest turns can still need a small scroll inside the screen.
- **The prep screen is about one screen** (was 2.4): Stats and Mutations are tabs, the explainer is folded behind a link, a stat's upkeep line shows once you raise it, and Back and Be born stay pinned at the bottom.
- Less empty space under every screen.

## 1.1.0 (17 Nov 2026)

No game rules changed (the sim snapshot is unchanged).

- **Pixel scene.** The top of the Play screen is now a drawn scene: your animal, your herd or pack, a nest, and whatever is hunting you, on a backdrop for the place's biome and the season (snow falls in winter, the river ripples). Name tags sit over you and the threat. All art is placeholder, written as 16 by 16 character grids in `src/ui/pixel/art.ts` with one shared 13-colour palette.
- **Classic view** switch in Settings brings back the emoji scene. Browsers without canvas get it automatically.
- **Credit.** "Built on the foundation laid by TierZoo" on the menu, with a Credits section in How to play. Both say the game is independent and not affiliated.
- Save schema version 3 (adds the Classic view setting). Older saves load as before.

## 1.0.0 (16 Nov 2026)

The first release meant for players, not only testers. No game rules changed: the balance sim's output is identical to 0.7.0.

**Saves**
- The save has a schema version and is repaired on load: missing fields get defaults, damaged values fall back safely, saves from every earlier build still load.
- A backup of the account is kept from the end of each life and is restored if the main save cannot be read.
- A life in progress that cannot be played (damaged, or from an incompatible build) is dropped with a notice instead of crashing.
- A warning appears if the device refuses to save (storage full or blocked).
- Save codes: copy your progress as text in Settings and load it on another device.

**Play**
- Minimap in the Surroundings panel: every place and path, fog for places you have not visited and cannot see, danger rings, a snowflake on ground that is deadly this winter, a star on the deer's goal. Tap a neighbouring place to travel.
- The map is now one explicit graph: places and paths are listed once, neighbours are derived, and a broken map (unknown place, repeated path, unreachable place) fails at startup.
- Action buttons are two across by default. Settings has a switch back to a single list.
- How to play: an in-game guide, on the menu, on the Play screen and behind the ? on tips (it replaces the link to GitHub).
- "Sight: tier N of 3" can be tapped for an explanation.
- A long flashcard now grows the panel instead of being cut off.
- Mayfly unlock: found by dying before adulthood in three separate lives, as any species (the old one-day rule could not be reached). The mayfly is revealed but not playable yet.

**Settings**
- Show the intro again, save codes, and Erase save (moved from the main menu, still two taps).

**App**
- Installable, and playable offline after the first visit (web app manifest, icons, service worker).
- Page title, description and share preview.
- No browser alert boxes; errors show on the screen.

**Project**
- `npm test` runs every check; the sim has a snapshot so rule changes cannot slip in unnoticed; GitHub Actions runs the checks and the build on each push.

## 0.7.0 and earlier

See the commit history and the project hub. 0.7.0 prep stat bars, 0.6.0 tutorial, 0.5.1 flashcard and panels, 0.5.0 wording pass.
