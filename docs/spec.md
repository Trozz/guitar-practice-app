# Fretshift: specification

**Status:** version 1 is built, apart from the tab view. Not yet tried with a live guitar or on an iPad. "Fretshift" is a working name.
**Last updated:** 26 December 2026

## 1. Summary

An app that helps a beginner get faster and cleaner at **moving** between positions on the guitar: from fret to fret, and from chord to chord.

It listens through a microphone or audio interface, shows where each finger goes, measures each move, and gives more practice to the slowest ones.

**The main idea:** the thing being practised is the transition, not the note or the chord. "Fret 1 to fret 5 on the A string" and "Em to Am" are the same kind of item, so both modes share one engine for timing, levels and progress.

### Who it is for

- First, its owner: a beginner with acoustic and electric guitars
- Later, possibly other beginners, if it turns out well

### What success looks like

- A useful practice session takes about 10 minutes and needs no planning
- The app can name your slowest transitions and show them improving
- You trust its hearing: it rarely marks a correct note or chord as wrong

## 2. Scope

### Version 1

- Tuner
- Audio setup: input choice, level meter, latency calibration
- Fret shift drill
- Chord library
- One-minute changes
- Progression loop
- Manual and adaptive speed
- "Wait for me" mode
- Guided 10-minute session
- Progress tracking, stored on the device, with export and import
- No-mic mode
- Left-handed view

### Later

- Scrolling tab view
- Fret Runner, an arcade-style game built on the fret shift drill
- Note hunt ("Find C on the A string", against the clock)
- Seventh chords, then barre chords
- Other tunings
- Accounts and sync

### Not planned

- Copyrighted songs or lyrics. Drills use generic chord progressions.

## 3. Platforms

One installable web app, usable offline.

| Device | Priority | Audio input |
|---|---|---|
| Laptop (macOS, Windows) | Primary | USB interface or microphone |
| Tablet (iPad) | Primary | Microphone. USB if Safari allows it, see section 9 |
| Phone (iPhone) | Supported, landscape | Same as iPad |

- Layouts must respect the phone's safe areas, as the camera cut-out covers one side in landscape.
- If iPad audio is not good enough in the browser, the fallback is a small native iOS app that handles audio capture and reuses the rest of the code.

**Test equipment:** MacBook Pro, iPad Pro, iPhone Pro, a Fender USB interface (model to confirm), and a BEAM Mini.

## 4. Mode 1: fret movement

### Fret shift drill

The player moves between two or more frets in time with a beat. Each step states the string, the fret and the finger.

The finger matters: one finger sliding from fret 1 to fret 5 is a different skill from playing frets 1 to 4 with four fingers. They are tracked as separate transitions.

| Level | Content |
|---|---|
| 1 | One string, neighbouring frets, one finger per fret (frets 1 to 4) |
| 2 | One string, one finger sliding a short way (such as 1 to 3) |
| 3 | One string, longer shifts (such as 1 to 5) |
| 4 | Shifts that also cross to a neighbouring string |
| 5 | Mixed sequences across all strings, with fret numbers hidden |

A level is passed with a clean round at 70 BPM. The player can also set up their own move: any string, any two frets from 1 to 12, and any fingers.

## 5. Mode 2: chords

### Chord library

Eight open chords. Fingers: I = index, M = middle, R = ring, L = little. Shapes read from the low E string to the high E string.

| Chord | Shape | Usual fingering |
|---|---|---|
| Em | 0 2 2 0 0 0 | M on A2, R on D2 |
| E | 0 2 2 1 0 0 | M on A2, R on D2, I on G1 |
| Am | x 0 2 2 1 0 | M on D2, R on G2, I on B1 |
| A | x 0 2 2 2 0 | I on D2, M on G2, R on B2 |
| D | x x 0 2 3 2 | I on G2, R on B3, M on high E2 |
| Dm | x x 0 2 3 1 | M on G2, R on B3, I on high E1 |
| C | x 3 2 0 1 0 | R on A3, M on D2, I on B1 |
| G | 3 2 0 0 0 3 | M on low E3, I on A2, R on high E3 |

In this table "A2" means A string, fret 2.

### Fingering depends on the next chord

A chord can have more than one fingering. The app picks the one that suits the move, and says why.

| Move | Fingering to use | What it gives you |
|---|---|---|
| Em to E | Em with M and R | Both fingers stay. Add the index |
| Em to Am | Em with I on A2, M on D2 | Middle finger stays on D2 |
| E to Am | Usual | The whole shape moves across one string |
| Am to C | Usual | Index and middle stay. Only the ring finger moves |
| Em to G | Em with I on A2, M on D2 | Index finger stays on A2 |
| A to D | A with M on D2, I on G2, R on B2 | Index stays, ring slides up one fret |
| G to C | G with R on low E3, M on A2, L on high E3 | Ring and middle each move across one string |

### Activities

- **Learn a chord:** untimed. Show the shape, then strum to check it. If it sounds wrong, pluck one string at a time to find the problem.
- **One-minute changes:** count clean switches between two chords in 60 seconds.
- **Progression loop:** change chord on the beat, with the next chord always visible.

### Levels

| Level | Content |
|---|---|
| 1 | Em to E, Em to Am, E to Am |
| 2 | Am to C, A to D, Em to G |
| 3 | G to C, D to G, Dm to Am |
| 4 | Three and four chord loops |
| 5 | Loops with faster changes and diagrams hidden until needed |

A level is passed at 20 changes a minute on every pair. Every level is open from the start. The app marks which one is up next, but does not lock the others.

## 6. Display

### Conventions

These follow what beginners' guitar apps already use, so there is nothing to relearn. Artwork and style are our own.

- Neck drawn horizontally, nut on the left, high E string at the top. Mirrored for left-handed players.
- **Colour and letter show the finger.** I, M, R or L appears on the dot, so colour is never the only clue. The colours run yellow, purple, blue, orange from index to little finger, in the same order as Yousician, so using both apps is not confusing.
- **Numbers always mean frets.** Finger numbers are not used anywhere.
- O marks an open string and X a string not to play.
- A small hand key stays on screen.
- Chord blocks on the timeline are neutral, so they cannot be mistaken for finger colours.
- Finger colours stay visible after a hit. Results are shown with an outline and icon.

### Showing the move

This is the part existing apps tend to leave out.

- Current finger positions fade as the next ones appear
- An arrow joins each finger's old and new position
- Fingers that stay put are clearly marked "stays"
- Position shifts in fret drills get a slide arrow

Example, Em to Am:

```
         1       2       3
e  o ||-------|-------|-------|
B    ||--[I]--|-------|-------|  index lands here
G    ||-------|--[R]--|-------|  ring goes down
D    ||-------|--[M]--|-------|  middle stays
A  o ||-------|--(i)--|-------|  index leaves here
E  x ||-------|-------|-------|
```

### Views

- **Neck view:** main view for both modes
- **Chord view:** current chord large, next chord beside it
- **Tab view:** optional scrolling tab, not built yet

All are drawn from the same data as SVG, not from image files.

## 7. Speed, scoring and progress

All numbers here are starting points, to be tuned through real practice.

### Speed

- Set in BPM. Chord drills start at 50 BPM with one change every four beats.
- **Manual:** the player sets it.
- **Adaptive:** up 4 BPM after two clean rounds in a row, down 6 BPM after a round under 60% correct. A clean round has at least 90% right and 60% on time.
- **Wait for me:** no beat. The drill moves on when the right note or chord is heard.

### Results

| Result | Meaning |
|---|---|
| Clean | Right note or chord, clear sound |
| Messy | Recognisably right, but buzzing or missing notes |
| Wrong | A different note or chord |
| Missed | Nothing heard in time |

- Timing is reported separately as early, on time or late. "On time" starts at within 150 ms of the beat.
- A messy chord counts as progress, not failure. Early chords buzz.
- If the app is unsure, it favours the player.

### Progress

For each transition, in each direction, store recent speed, accuracy and consistency. This drives:

- The list of slowest transitions
- What the guided session picks next
- Personal bests, streaks and level unlocks

In one-minute changes and "wait for me", speed is the time between one accepted sound and the next.

### Guided session

1. Tune up (1 minute)
2. Fret shifts (3 minutes)
3. Chord changes, weighted towards slow pairs (4 minutes)
4. Beat your best on one drill (2 minutes)

Any drill can also be started directly.

## 8. Audio

### What it can and cannot tell

| Question | Answer |
|---|---|
| Which note was played? | Yes, for single notes |
| Which string was it on? | Not reliably. Fret 5 on most strings matches the next open string. Show the position and trust the player |
| Was that the expected chord? | Realistic, by comparing the sound with the expected notes |
| Which string in a strum was wrong? | Not reliably. Use the one-string-at-a-time check |

Chords that share two of their three notes are the hardest to tell apart, such as Em and E, Am and C, or D and Dm. These pairs need specific testing.

### Requirements

- Turn off the browser's echo cancellation, noise suppression and automatic gain
- Let the player choose the input device and channel
- Show a live level meter, and make clear which input is in use
- Calibrate latency per device, and judge timing from the audio itself, not from when the screen updates
- Stop the metronome being heard as playing: offer a visual beat, and suggest headphones
- Warn about Bluetooth headphones, which add delay
- Process all audio on the device. Never record or upload it

### No-mic mode

For noisy rooms or refused permission. The app keeps the beat and the player marks each round as clean, messy or wrong. These results are stored separately from measured ones.

### Measured so far

Tested with recordings of single acoustic and electric guitar notes, mixed into strums and melodies. This is not the same as a live guitar in a room, so expect to tune it.

| Test | Result |
|---|---|
| Chord changes, with old strings still ringing | 336 of 336 accepted. The old chord was never mistaken for the new one |
| Strums with one string dead | 177 of 192 accepted. 27 of 1,344 checks accepted a wrong chord |
| Single notes, frets 0 to 5, five sound conditions | None missed. A few heard an octave or more out, which the drills allow for |
| Timing of single notes | 90% fall within about 11 ms of the true start |
| Metronome clicks | Not mistaken for playing |

## 9. Risks

### USB audio on iPad and iPhone

The biggest unknown. WebKit's bug tracker has reports from 2021 to April 2026 of Safari listing a USB interface but recording from the built-in microphone instead. Some devices work, and no general fix is confirmed.

- [WebKit bug 211192](https://bugs.webkit.org/show_bug.cgi?id=211192)
- [WebKit bug 311639](https://bugs.webkit.org/show_bug.cgi?id=311639), closed as being handled outside WebKit

The BEAM Mini is known to work with Yousician on iOS, which is a native app. That suggests the native fallback is workable, but does not show that Safari will work.

**Quick check, no code needed:**

1. Connect the interface to the iPad over USB, with headphones in the interface
2. Open an online tuner in Safari and allow the microphone
3. Play a string, then stop and whistle at the iPad
4. If it hears the guitar but not the whistle, USB works. If it hears the whistle, Safari is using the built-in microphone

### Others

| Risk | Response |
|---|---|
| Chord checking is not accurate enough | Test early on real guitars. Fall back to one string at a time |
| Latency makes scoring feel unfair | Calibration, generous timing, "wait for me" mode |
| Browser clears saved progress | Export and import, and encourage installing the app. Safari is the strictest |
| Scope grows before the basics work | Fret Runner waits until note detection is trusted |

## 10. Technical outline

TypeScript, React and Vite, with Web Audio for sound and the browser's local storage for progress. There is no server side. The files can be served by a container or by GitHub Pages.

| Part | Job |
|---|---|
| Audio source | Supplies samples. Browser version first, native iOS possible later |
| Detectors | Turn samples into notes, chord checks and note starts |
| Drill engine | Runs steps, timing, scoring and speed. Knows nothing about audio devices or screens |
| Music data | Chords, fingerings, transitions and drills |
| Views | Draw the neck, chords and tab |
| Progress store | Saves results and picks what to practise |

Keeping the audio source separate is what makes the native fallback cheap. Keeping the drill engine separate means it can be tested without a guitar.

## 11. What comes next

1. **Try it with real guitars** on the MacBook, then the iPad and iPhone, with each input. Tune the detection and the scoring numbers.
2. **Decide on iPad audio:** keep the browser, or add the native app for audio.
3. **Tab view.**
4. **Fret Runner**, once note detection is trusted.

The separate audio test page was dropped. The Sound screen does that job: it shows the input, level, and the note or chord heard.

## 12. Open questions

- Does USB audio work in Safari with the BEAM Mini, and with the Fender interface?
- Which Fender interface is it?
- Will it be served from GitHub Pages, the container, or both? Pages gives the iPad and iPhone the https address they need. The README covers each option.
- Is a microphone near an acoustic guitar or amp accurate enough for chords on the iPad?
- Is "Fretshift" the final name?
