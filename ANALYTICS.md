# Analytics events

Mayfly counts plays on the website only, with Google Analytics 4 and PostHog. This file lists every event and field.
Keep it in step with `src/ui/analytics.ts`, `src/ui/playEvents.ts` and `src/ui/posthog.ts`, and keep
`public/privacy.html` in step with it.

## When anything is sent

Nothing is sent unless all of these hold:

- it is the website (including itch.io), not the iPhone or Android app,
- the player has left Settings > Privacy > "Count my plays anonymously" on,
- the browser sends neither Global Privacy Control nor Do Not Track,
- for GA, `GA_MEASUREMENT_ID` is a real `G-` id; for PostHog, the key starts with `phc_`.

Never sent: the animal's name, anything the player typed, an email, an account. Page addresses lose their query and
fragment; referrer addresses are dropped (PostHog keeps only `$referring_domain`).

Both services get the same id: a random number kept in the game's own save (`mayfly_stats_id`). Erase save forgets it.
PostHog runs with `persistence: memory` (no cookies, no storage of its own) and `person_profiles: identified_only`
(no person profiles, since the game never identifies anyone).

## Fields on every event

| Field | Where | Meaning |
|---|---|---|
| `app_version` | GA, PostHog | game version, such as 2.1.0 |
| `stage` | GA, PostHog | `dev`, `test` or `live`; filter on `live` for real players |
| `debug_mode` | GA (dev, test) | puts dev and test plays in GA4 DebugView |

PostHog also carries the current game state on every event and every error, from the moment a life starts or is
resumed until it ends: `species`, `turn`, `place`, `hp`, `food`, `energy`, `safety`, `threat_up` (a threat is showing).

## Summary events (GA and PostHog)

| Event | Fields | When |
|---|---|---|
| `life_start` | species, life_number, first_life, mutations, place | a new life begins |
| `life_end` | species, outcome, cause (no name, 100 chars), turns, place | a life ends |
| `life_resume` | species, turn | a saved life is picked up from the menu |
| `life_leave` | species, turn, place, screen, threat, hp | the page is hidden or closed mid-life (sent by beacon) |

PostHog also records `$pageview` and `$pageleave` with browser, device, screen size and referring domain.

## Detailed play events (PostHog only)

All carry `species` and `turn` unless noted. Meters are `hp`, `food`, `energy`, `safety` after the turn.

| Event | Fields | When |
|---|---|---|
| `life_setup` | place, traits (comma list, mutations and signatures included), trait_count, birth_quirk (yes/no), stat_* | a life begins, how the animal was built |
| `turn_played` | action, target, via (`card`, `line`, `fast_forward`), place, moved_to, event, event_kind, new_event, meters, hp_change, food_change, energy_change, ended | every turn |
| `fast_forward` | action, from_turn, to_turn, steps, stop, place, meters | a one-tap repeat finishes; each of its turns also sends `turn_played` |
| `threat_met` | place, threat, predator, warned, caught, meters | a new threat appears |
| `threat_result` | place, threat, predator, action, outcome, hp_change | the turn that answered a threat |
| `goal_step` | step | a part of the goal is newly done |
| `goal_change` | good, rank, herd | the goal line moved (rank or herd change) |
| `young` | kind, count, moment, place | young are born or raised |
| `trait_gained` | trait | the animal gains a trait mid-life |
| `place_first_visit` | place, from | first visit to a place in this life |
| `life_abandon` | place, meters | the player abandons a living animal to start again |
| `life_summary` | outcome, turns, place, meters, litters, rank, herd, rests, gorges, places_seen, traits | a life ends, in more detail than `life_end` |
| `summary_action` | outcome, action (`again`, `menu`, `details`, `left`), seconds, life_number, first_life (no turn) | on the end screen: Live again, Main menu, opening Experience, or the page hidden or closed there (by beacon); each action once per end screen (2.6.14) |

## Free roam (2.10.4)

His rule (Dec 29): "build it observable". Free roam sends the board's event names where they fit, so one funnel
covers both, plus its own. Every free-roam event carries `mode: roam`. The detailed ones also carry where the life
stands: `species`, `sex`, `day`, `time` (morning, day, dusk, night), `season` (0 spring to 3 winter), `place`, and the
meters `health`, `food`, `water`, `energy` (0 to 100); PostHog keeps the same fields on every event and error while a
free-roam life runs. Sent from `src/ui/roam/roamEvents.ts`, worked out by comparing the life before and after each
change, so the game's rules are untouched. Same gates and rules as above: no animal names, nothing typed.

| Event | Where | Fields | When |
|---|---|---|---|
| `life_start` | GA, PostHog | species, sex, life_number, first_life, place, birth_luck (lucky, average, unlucky), season, practiced | a free-roam life begins |
| `life_resume` | GA, PostHog | species, day | a kept life is picked up with Continue |
| `life_end` | GA, PostHog | as above (outcome, cause) | the life ends |
| `life_leave` | GA, PostHog | species, day, place, screen `roam`, threat, hp | the page is hidden or closed mid-life (beacon) |
| `species_unlock` | GA, PostHog | species | a free-roam life opens an animal |
| `life_summary` | PostHog | outcome (won, died, old), cause, days, steps, places_seen, finds, notes, litters, young, herd, rank | the life ends |
| `summary_action` | PostHog | outcome, action (`again`, `another`, `title`) | on the end screen |
| `life_abandon` | PostHog | species, day | a kept free-roam life is abandoned from the title |
| `threat_met` | PostHog | predator, threat, map_hunt, choices | a hunter's choice comes up |
| `threat_result` | PostHog | predator, action (the choice), outcome (safe, hurt, killed), hp_change | the choice is played out |
| `goal_step` | PostHog | step | a step on the goal sheet is newly done |
| `place_first_visit` | PostHog | place, from, steps | first time in a place this life |
| `curious_find` | PostHog | find (its kind), note, new_note | a curious find is picked up |
| `note_learned` | PostHog | note | a field note learned another way (meeting an animal, the Falls) |
| `young` | PostHog | kind, count, moment `born`, follow | the first young of a brood appear |
| `care_done` | PostHog | care (`teach_young`, `improve_home`, `mark_ground`), count, ground, finished | a lesson, a load home, a scent post |
| `little_goal` | PostHog | goal | one of today's little goals is done |
| `roam_act` | PostHog | act (eat, drink, sleep, call and the rest), ok, food_change, water_change | the big or small button |
| `roam_day` | PostHog | steps, meals, finds, places_seen | a new day starts |
| `practice_start` | PostHog | species, sex, life_number, first_life | the practice clearing opens |
| `practice_step` | PostHog | step, index (2 to 8), left_by (`did`, `next`), seconds | a practice step is reached; left_by says how the one before was left |
| `practice_skip` | PostHog | step, index, seconds | Skip practice |
| `practice_done` | PostHog | seconds, fox (hid, seen, run) | Start my life |
| `practice_exit` | PostHog | step, index, seconds | back to the title from the practice |

The first-session funnel in PostHog: `$pageview`, `practice_start`, `practice_done`, `life_start`, `goal_step`,
`life_end`.

## Errors (PostHog only)

PostHog error tracking sends `$exception` events with the error type, message and stack trace, plus the game state
fields above:

- uncaught errors and unhandled promise rejections anywhere in the page,
- crashes caught by the crash screen, with `caught_by: crash_screen`.

At most 20 errors are sent per page load. Console errors are not sent. Find them in PostHog under Error tracking.

## Not used

No session recording, heatmaps, autocapture of clicks, surveys, feature flags or performance capture. Turning on
session recording would need a privacy policy change first.

## Rate limits

PostHog's client limit is 20 events per second with a burst of 300, so a long fast-forward is not dropped.
