# Pomodoro Focus Timer 🍅

A beautiful, mobile-first Pomodoro timer — one tomato at a time.

**Live:** https://siddhesh3586.github.io/pomodoro-timer/

## Features

- Focus / short break / long break timer with an animated progress ring and
  a travelling dot, timestamp-based so it never drifts
- Tasks with tomato estimates — finishing a focus session automatically
  credits the active task
- Daily goal with animated progress, today's sessions/minutes, all-time
  tomatoes and a day streak (count-up numbers)
- Last-7-days focus chart and a recent-sessions log
- Distraction parking lot: jot intruding thoughts mid-focus, review on break
- Rhythm presets (Classic 25/5/15, Deep work 50/10/20, Sprint 15/3/10,
  Study 45/10/25) plus fully custom durations in Settings
- Auto-start breaks/focus, gentle WebAudio chime, optional last-5-seconds
  tick, browser notifications, +1/−1 minute adjustments
- Break breathing ritual, keyboard shortcuts (Space / R / S / 1 / 2 / 3),
  live countdown in the tab title
- Dark/light themes; mode-aware accent colours (tomato → sage → mustard)
- Everything saved in `localStorage` — no account, no backend, no tracking

## Tech

Plain HTML, CSS and vanilla JavaScript. No build step, no dependencies.
Premium motion: spring easing, staggered reveals, sheen sweeps and grain —
transform/opacity only, with `prefers-reduced-motion` support.

Built by [Siddhesh](https://github.com/Siddhesh3586).
