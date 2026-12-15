# Saves: lasting on the phone, and cloud saves

The plan for saves in the App Store and Google Play apps, written 15 Dec 2026 for the store launch. Akshay's
call: saves must last before the store launch, and follow players across devices (cloud saves).

## What we have today (dev, after 2.2.0)

- **One way in.** Every save read and write goes through `src/ui/storage.ts`. Where the slots live is decided
  by a backend in `src/ui/saveBackend.ts`, so the store apps can change it without touching the game.
- **Website and itch.io** (`webBackend`): the browser's localStorage, one copy per browser and per address.
  The game asks the browser not to clear it (`navigator.storage.persist`). Save codes move an account by hand.
  On itch.io the game runs in a frame of the itch page, and a browser may clear a frame's storage by itself even so
  (an iPhone player lost an itch save this way on Dec 15 2026; the website copy was fine). Since 2.3.5 the game on
  itch says once, past level 1, that a save code keeps a backup, and Settings says it next to the save code
  (`saveHint.ts`; the slot `species_itch_hint_v1` only remembers that the note was shown).
- **Phone apps** (`appBackend`): native storage first (Capacitor Preferences: UserDefaults on iPhone,
  SharedPreferences on Android), which the phone keeps until the app is deleted. See Step 1.
- **Three save slots**, names fixed forever: `species_account_v1` (the account), `species_account_backup_v1`
  (the account as it was at the end of the last life) and `species_run_v1` (the life in progress). A fourth,
  `species_sync_v1`, holds this device's random id and its cloud epoch; erasing everything keeps it.
  The schema version is inside the account (`SAVE_VERSION`, now 8); `normalizeAccount` upgrades older saves.
- A full account is about 1.3 KB as JSON.

## What follows a player and what stays on the device

| Data | Cloud | Why |
|---|---|---|
| Account (unlocks, XP, mastery, codex, settings) | Yes | This is the progress players lose today. |
| Backup slot | No | It guards against a bad write on this device only. |
| Life in progress | No | A life belongs to the device it is played on, as with save codes. Syncing it could let one life be played twice, or roll a life back mid-way. |
| Play logs, anonymous stats id, log key | No | Not saves. The stats id must stay per device. |

## Step 1: native storage first in the apps (done on dev)

Before, the web view held the real copy and native storage a mirror, so when both existed and differed the web
view won, and a full web view meant a lost save. Now:

- `prepare()` reads every slot from native storage into memory before the game starts.
- Reads come from that memory; writes go to memory, native storage and the web view (the web view copy stays
  so a rollback to the old build still finds its saves).
- At launch native storage wins; the web view copy is used only when native has nothing (first launch after
  the update).

Free extras that already apply: Android Auto Backup is on (`allowBackup="true"`), so native saves are backed up
to the player's Google account and come back on a new phone or a reinstall. On iPhone, device backups include
the app's native storage. Neither is live sync, but both are worth testing before launch.

## Step 2: cloud saves

| Option | Player needs | Web/itch joins? | Notes |
|---|---|---|---|
| **iCloud key-value store** (iPhone) | Signed in to iCloud | No | 1 MB per app, our save is 1.3 KB. No Game Center sign-in, no iCloud Drive needed. Tiny API; iCloud tells the app when another device changed the value. |
| Game Center saved games (iPhone) | Game Center sign-in **and** iCloud Drive turned on | No | Same data in iCloud, but two more things the player must have on. Fails quietly when iCloud Drive is off. |
| GameSave framework (iPhone) | iCloud Drive | No | Handles conflicts and offline for us, but needs iOS 26 or later. Worth a second look once that is the minimum. |
| **Play Games Saved Games** (Android) | Play Games profile (automatic sign-in in Play Games Services v2) | No | The only live sync on Android. Up to 3 MB per save. Guest mode does not sync. Must be turned on in Play Console. |
| Mayfly's own cloud (Cloudflare, with a sync code) | Nothing but the code | **Yes** | The only option that links iPhone, Android and the website. But Mayfly then holds player data (privacy page, store data forms), and a lost code is a lost link. |

**Choice: iCloud key-value store on iPhone, Play Games Saved Games on Android, and save codes stay as the
bridge between platforms and the website.** Platform clouds work with nothing for the player to set up, and
Apple and Google hold the data in the player's own account. Game Center stays free for leaderboards and
achievements later. If players ask for automatic cross-platform sync, Mayfly's own cloud is the follow-up.

No maintained Capacitor plugin covers saved games (`@openforge/capacitor-game-connect` does sign-in,
leaderboards and achievements, for Capacitor 3 to 5). So we write two small local plugins inside `ios/` and
`android/` with the same three calls (`get`, `put`, `onChange`), and a `cloudBackend` in `saveBackend.ts` that
wraps the native-first app backend.

### The cloud copy

One value, a JSON envelope around the account:

```
{ "format": 1, "saveVersion": 8, "epoch": 0, "savedAt": "2026-12-15T10:00:00Z", "device": "<random id>",
  "account": { ... } }
```

- **When it syncs.** Pull at launch (inside `prepare()`, with a short time limit so offline never blocks the
  game), push at the end of each life (where the backup is already refreshed), pull again when the app comes
  back to the foreground. Never every turn.
- **Versions.** A cloud copy from an older build goes through `normalizeAccount`, as saves do today. A cloud
  copy from a newer build than the app knows (`saveVersion` higher) is never merged or overwritten: the game
  plays the local save and says "Update Mayfly to load your newer save".
- **Conflicts.** When the two accounts differ, keep the one with more lives played (then more XP, then the
  newer `savedAt`), and carry over from the other anything that only ever grows and is never spent: opened
  species, found hidden species, codex progress and tutorial flags. Gene Points are spent, so they come only
  from the kept account. No question to the player in the usual case; nothing they unlocked is lost. This is
  `resolveSync` in `src/engine/sync.ts`, tested like the rest.
- **Starting over on purpose.** Loading a save code or erasing all data must not be undone by the next merge
  from the cloud. Both raise `epoch`; a higher epoch wins outright and a lower one is ignored. Erase also says
  that it clears the cloud save on every device.
- **First time on.** A device that already has progress when cloud saves arrive merges with the cloud copy,
  never overwrites it.
- **Settings** gets one line: "Cloud save: iCloud, saved 2 min ago" (or Google Play Games), or why it is off.

### Order of work

1. Dev, no accounts needed (done): native-first app backend, the envelope and `resolveSync` / `mergeAccounts`
   in `src/engine/sync.ts`, the epoch (raised on erase and on loading a save code), with tests in
   `scripts/storage.ts`. Not yet wired to any cloud, so players see no change.
2. Android plugin and Play Games Saved Games, tested on two phones with one Google account.
3. iPhone plugin and iCloud key-value store, tested on two devices with one Apple ID (needs a Mac with Xcode).
4. Privacy page line: cloud saves live in the player's own iCloud or Google account, not with Mayfly.

## Only Akshay can do these

Nothing here has been opened, signed or accepted.

- Join the Apple Developer Program (paid yearly) and create the Mayfly app in App Store Connect with bundle ID
  `dev.startswithakshay.species`. That ID cannot change after the first upload.
- In the Apple developer site, turn on the iCloud capability (key-value storage) for that app ID. Game Center
  only if we add leaderboards.
- iPhone builds and signing need a Mac with Xcode, signed in to the developer account (automatic signing is
  fine).
- Register a Google Play developer account (one-time fee, identity check) and create the Mayfly app in Play
  Console with package name `dev.startswithakshay.species`.
- In Play Console: set up Play Games Services for the app, turn on Saved Games, and add the app's signing key
  fingerprints (SHA-1 of the upload key and of the Play App Signing key) to its credentials.
- Create the Android upload key and keep it safe, and enrol in Play App Signing.
- Add test accounts (Play Games testers, TestFlight testers) and have two devices on one account for each
  platform.
- At submission: the App Store privacy answers and the Play data safety form.
