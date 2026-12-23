# Which computer tool works best for Claude?

[computer-use-mcp](https://github.com/domdomegg/computer-use-mcp) lets Claude look at a screen and use the mouse and keyboard. Its maintainer asked for a test of different versions of the tool ([#81](https://github.com/domdomegg/computer-use-mcp/issues/81)). This is that test: 12 versions, 785 runs. **[Open the results](https://bortlesboat.github.io/computer-use-toolset-eval/)** to see everything Claude saw and did in each run.

Claude got five small tasks on a Linux desktop: open an app, find a page, fill in a form, change a setting, move files. Opus 5.6 and Sonnet 5.6 did each one five times with today's tool and five times with the best version, side by side:

| | Passed | Tool calls | Seconds | Cost |
| --- | --- | --- | --- | --- |
| Today's tool | 50 of 50 | 13.1 | 21.5 | $0.060 |
| Best version (`combined-drag`) | 50 of 50 | 8.7 | 14.0 | $0.031 |

Those are averages per run. Haiku 5.5, with three tries each, went from 19.3 calls to 11.2.

## What the best version changes

1. **A screenshot waits until a second after the last action.** Today it often comes too early and Claude has to look again. That happened after 81 of 157 screenshots, against 1 of 144 with the best version. The wait alone saves 4 calls and 3 seconds per run, waiting included.
2. **A drag takes a start point.** Today it starts wherever the cursor is. Across the versions that work that way, Opus and Sonnet moved the wrong file in 12 of 100 runs of the file task, noticed, and put it back. It never happened with today's tool (28 runs), but it did in 5 of 12 runs with only the wait added. With a start point it was 0 of 16.
3. **One tool per action** instead of one tool that takes an `action`. Claude writes a third less, and next to today's tool that alone makes runs a third faster. Once screenshots wait, little of that is left.
4. **No red crosshair on the cursor.** Alone this is worse: Sonnet got the form wrong in 6 of 10 tries, because an early screenshot still showed an empty checkbox and it clicked again. Once screenshots wait, it makes no difference.

## All versions

| Version | What's different from today | Tool calls | Seconds |
| --- | --- | --- | --- |
| `combined-drag` | All four changes above | −4.4 (−5.1 to −3.7) | −7.5 (−8.9 to −6.2) |
| `combined` | All but the drag's start point | −3.0 (−3.7 to −2.2) | −4.2 (−5.5 to −2.6) |
| `waits` | A screenshot waits until a second after the last action | −4.0 (−4.4 to −3.5) | −2.7 (−3.8 to −1.6) |
| `waits-no-crosshair` | That, and no crosshair | −4.4 (−5.5 to −3.1) | −3.7 (−5.0 to −2.2) |
| `wait-argument` | Claude can pass `wait_ms` with a screenshot | −2.8 (−3.7 to −2.1) | +0.4 (−2.6 to +3.6) |
| `auto-screenshot` | Every action returns a screenshot taken a second later | −7.9 (−8.6 to −7.2) | −2.3 (−3.6 to −0.9) |
| `per-action` | One tool per action | −1.6 (−2.2 to −0.9) | −6.9 (−7.5 to −6.3) |
| `elements` | Can also list what's on the screen from the accessibility tree | −0.6 (−2.1 to +1.2) | −2.8 (−5.0 to −0.5) |
| `one-window` | Can also look and click inside one window | −1.2 (−2.0 to −0.4) | −0.4 (−2.5 to +1.7) |
| `hybrid` | One tool for screenshots, one for everything else | −0.9 (−1.9 to +0.2) | −1.1 (−2.2 to −0.1) |
| `no-crosshair` | No crosshair | −0.4 (−1.6 to +1.0) | +0.2 (−0.9 to +1.4) |

The difference per run with Opus 5.6 and Sonnet 5.6, with a 95% range. Each version is compared with today's tool in the same batch, because Claude answers faster at some times than at others.

## What this can't tell you

- The tasks are easy: 775 of the 785 runs passed, and the 10 that didn't are all the form without the crosshair. So this shows how much work Claude needs, not what it can do.
- It's one Linux desktop. Nothing here was tried on a Mac or on Windows.
- All versions, today's included, have the Linux fixes from [#125](https://github.com/domdomegg/computer-use-mcp/pull/125). Without them, dragging and scrolling don't work right on this desktop.
- There are three to ten tries per version, model and task.
- The changed versions run in a small proxy in front of the real server. It lists the actions in a slightly different order.

## Files

- `runs/<batch>/<run>/messages.json` is the whole conversation, and `run.json` has the result, calls, time and cost.
- `node make-pages.mjs <results folder>` makes the pages.
- The code of the test is in [`eval/`](https://github.com/Bortlesboat/computer-use-mcp/tree/eval/toolset-shapes/eval).
