# 5/3/1 Training Log

A small offline web app (PWA) for running Jim Wendler's 5/3/1 strength program and logging your lifting and bodyweight. It runs fully on your phone, needs no account, and stores your data only on your device.

**Open it:** https://jangimpelj.github.io/531/

## Install on iPhone

1. Open the link above in **Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Always use the home-screen icon. The installed app keeps its own data, separate from Safari tabs.

After the first visit it works without internet.

## What it does

- **Setup:** enter a weight and the reps you can do with it for each lift. The app estimates your max and sets your training max (TM) to 90% of it.
- **Next session:** shows warm-up, work sets and assistance with exact weights and the plates per side. Sessions come in order, with no fixed weekdays, so you train whenever you can.
- **Assistance on the go:** add exercises for today (recent ones first, or type any name), change sets and reps, or remove them. Tick "Also add to future sessions" to keep a new one.
- **Logging:** tap a set when it's done. For the last set ("5+", "3+", "1+"), enter your reps. The app shows how many reps beat your best estimated max at that weight.
- **Previous numbers:** each lift shows your top set from last time, and each assistance exercise shows its last weight, reps and sets.
- **Cycle review:** after the last session of a cycle it proposes new TMs. You can change them before confirming.
- **History:** a chart of your estimated max per lift, rep records, and every session. You can edit or delete a session.
- **Bodyweight:** a log with a trend chart. You can also enter it when you finish a session.
- **Backup:** export everything to a JSON file (on iPhone you can save it to Files or iCloud Drive) and import it again.

## The rules it follows

- Training max = 90% of your max. Estimated max = weight × reps × 0.0333 + weight.
- Weekly sets (Option 1 by default):

  - Week 1: 65%×5, 75%×5, 85%×5+
  - Week 2: 70%×3, 80%×3, 90%×3+
  - Week 3: 75%×5, 85%×3, 95%×1+
  - Deload: 40%, 50%, 60% ×5

  Option 2 starts weeks 1 and 2 heavier (75/80/85 and 80/85/90).
- Warm-up before work sets: 40%×5, 50%×5, 60%×3.
- **3 days a week:** the four lifts rotate through 15 sessions, which is 12 work sessions plus 3 deload sessions (press and deadlift together, then bench, then squat). A 4-day option is in Settings.
- **After each cycle:** if you hit the prescribed reps on every last set, the TM goes up by 2.5 kg (press, bench) or 5 kg (squat, deadlift). If you missed any, the lift stalled, and its TM resets to 90% of your best estimated max from that cycle.
- **Assistance templates:** Boring But Big (default: the main lift 5×10 at 50% of TM, plus one accessory), The Triumvirate, I'm Not Doing Jack Shit, Periodization Bible, and Bodyweight. You can edit the exercises in Settings.

## Your data

Everything is stored in the browser's IndexedDB on your device. Nothing is sent anywhere. Export a backup now and then: the app reminds you after three weeks. If you delete the home-screen app, its data goes with it.

## Development

Plain HTML, CSS and JavaScript modules. There is no build step and nothing to install.

```
py -m http.server 8531      # then open http://127.0.0.1:8531/
```

- `js/program.js`: the 5/3/1 rules (pure functions)
- `js/db.js`: IndexedDB storage, export and import
- `js/app.js`: the screens
- `js/charts.js`: SVG line charts
- `sw.js`: offline cache. **Bump `VERSION` in it whenever you change any file**, so installed apps update.
- `tests.html`: open it via the local server to run the program-logic tests (based on the book's worked examples).
- `tools/make_icons.py`: regenerates the app icons.

Based on the 5/3/1 method described by Jim Wendler. Not affiliated with or endorsed by him. Buy the book to learn the program properly.
