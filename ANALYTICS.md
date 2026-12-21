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

## The first-life split (2.6.17)

Half of new players start as the mouse, the other half as a random one of mouse, hare, deer and wolf (`src/ui/firstLife.ts`).
Every event carries `first_arm`. To compare: take players whose `life_start` has `first_life` true, group by `first_arm`
(and `species` for the random arm), and count how many later send a `life_start` with `life_number` 2. `summary_action`
shows what each arm did on the first end screen.

## Fields on every event

| Field | Where | Meaning |
|---|---|---|
| `app_version` | GA, PostHog | game version, such as 2.1.0 |
| `stage` | GA, PostHog | `dev`, `test` or `live`; filter on `live` for real players |
| `debug_mode` | GA (dev, test) | puts dev and test plays in GA4 DebugView |
| `first_arm` | GA, PostHog | 2.6.17, players who started fresh since then: `mouse` (first life as the mouse) or `random` (first life as a mouse, hare, deer or wolf at random). Compare second lives by arm. |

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
