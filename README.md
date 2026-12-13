# Forge — workout tracker

A cross-platform (iOS + Android) training log built with Expo / React Native. All data stays on the phone in a
local SQLite database — no account, no backend. Every feature is free.

## Features

| Area | What you get |
| --- | --- |
| **Workout day** | Week strip + day navigation, exercise cards with sets, PR trophies, session summary (exercises / sets / volume), empty state with *Start new workout* and *Copy previous workout* |
| **Tracking** | Big −/+ steppers per field, optional note per set, prefill from last set or last session, tap a set to edit/delete, "last time" values, exercise switcher for the whole workout, Track / History / Graph / Records tabs |
| **Exercise types** | Weight & Reps, Distance & Time, Weight & Distance, Weight & Time, Reps & Distance, Reps & Time, Weight, Reps, Distance, Time |
| **Reordering** | Drag-and-drop (≡ handle) on the Workout tab, in *Reorder & supersets* and in the routine editor |
| **Routines** | Reusable templates with supersets, planned sets and targets; start one on any day, or save a logged workout as a routine |
| **Supersets** | Add several exercises as a superset, link/unlink existing ones, join another superset, copy a superset from a past workout, auto-advance to the next exercise after each set |
| **Library** | ~107 common exercises across Abs, Back, Biceps, Cardio, Chest, Legs, Shoulders, Triceps; search; custom exercises and categories (name + color); per-exercise weight/distance unit |
| **Calendar** | Month view with colored muscle-group dots, list view, category & exercise filters, day preview, copy any past workout into a day |
| **Progress** | Per-session graph (est. 1RM, max weight, volume, reps, distance, time, pace), personal records, rep-max table |
| **Rest timer** | Start manually from the tracker (*Start rest*) or the timer sheet; presets, ±15 s, vibration when done; optional auto-start in Settings |
| **Settings** | kg/lb, km/mi, weight step, rest default, week start, theme (system/dark/light), JSON backup export/import |

## Run it

Requires **Node.js 22 or newer** (see `.nvmrc`). Works the same on macOS, Windows and Linux.

```bash
npm install
npm test            # unit + SQLite repository tests
npm run typecheck
npm run lint
```

### On your phone (recommended: installable build, nothing exposed)

Build with EAS (needs a free Expo account; iOS installs also need an Apple Developer account):

```bash
npx eas-cli@latest build --profile preview --platform android   # APK you can install directly
npx eas-cli@latest build --profile preview --platform ios       # internal distribution
```

EAS asks for an Android package name / iOS bundle identifier on the first build.

### Live development with Expo Go

`npm start` runs the Metro dev server on **localhost only**. That works with an iOS simulator / Android emulator, or an
Android phone over USB:

```bash
adb reverse tcp:8081 tcp:8081
npm start      # then press "a"
```

To load the app on a phone over Wi-Fi you have to run `npx expo start --lan`. Be aware that this serves the app's
JavaScript bundle to **anyone on the same network** while it runs — only do it on a trusted network and stop it when
done. Avoid `--tunnel`, which makes the bundle reachable from the internet.

## Project layout

```
src/
  app/                 Expo Router screens
    (tabs)/            Workout (index), Calendar, Routines, Exercises, Settings
    routine/[id]       Routine editor (drag to reorder, supersets, targets)
    start-routine      Pick a routine to add to a day
    save-routine       Save a day's workout as a routine
    track/[entryId]    Set logging + history/graph/records for one exercise in a workout
    exercise/          Exercise detail and create/edit form
    category/          Category list and create/edit form
    exercise-picker    Multi-select chooser (add, add as superset, calendar filter)
    superset           Add-to-superset options
    organize           Reorder exercises, link/unlink supersets
    copy-workout       Copy a previous workout into a day
    calendar-filters   Month/list view + category/exercise filters
    rest-timer         Rest timer sheet
  db/                  SQLite schema + seed, repository, live queries, backup
  domain/              Pure logic: exercise types, units, dates, PRs/records, supersets
  components/          Feature components (cards, chart, month grid, stepper…)
  state/               Settings, rest timer, small cross-screen stores
  ui/                  Theme tokens and primitives
```

## Data model

- A **workout** is every `workout_entries` row on a date (`YYYY-MM-DD`, local time).
- Entries with the same `superset_id` form a superset; positions keep members contiguous.
- Sets store canonical units — kg, meters, seconds — and are converted for display.
- A set earns a **PR trophy** when no earlier set is at least as good on every dimension of its type
  (e.g. weight & reps: no earlier set with both ≥ weight and ≥ reps; distance & time: further in less time).
- Backups are plain JSON; imports are validated before anything is replaced.

## Importing from FitNotes

Convert a FitNotes backup (`.fitnotes`) into a Forge backup, then use **Settings → Import backup** on the phone
(needs Python 3):

```bash
npm run fitnotes -- ~/Downloads/FitNotes_Backup.fitnotes ~/Downloads/Forge_Backup_from_FitNotes.json
```

Workouts, sets, set comments, supersets, custom exercises/categories and units are converted. Exercises whose names
match Forge's library are mapped onto it (so they get translated); the rest become custom exercises.

## Publishing to GitHub

```bash
git init
git add -A
git commit -m "Forge: initial version"
git branch -M main
git remote add origin https://github.com/<you>/forge-fitness.git
git push -u origin main
```

`app.json` contains the EAS project id (`extra.eas.projectId`); it is an identifier, not a secret. Android signing keys
live on Expo's servers, not in this repo.
