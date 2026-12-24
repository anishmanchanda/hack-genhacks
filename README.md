# Safe to Play

**Check a video or GIF for dangerous flashing without watching it.**

About 1 in 100 people have epilepsy, and around 3% of them have photosensitive epilepsy, where flashing lights can trigger a seizure ([Epilepsy Society](https://epilepsysociety.org.uk/about-epilepsy/epileptic-seizures/seizure-triggers/photosensitive-epilepsy)). Clips online often start playing by themselves. Checking one by eye means looking at the very thing that could hurt you.

Safe to Play opens the clip, never plays it, and tells you whether it breaks the published flash limit. If it does, it can make a calmer copy, then checks that copy too. Your clip never leaves your device.

![A failing clip shown as a still picture, with the flashing area outlined](docs/result.jpg)

Demo: [[DEMO]] · Video: [[VIDEO]]

## Run it

You need Python 3 to serve the page, and Node 20 or newer for the tests. There is nothing to install.

```bash
PORT=8000 sh run.sh   # then open http://127.0.0.1:8000
sh test.sh
```

## How it works

1. **Read.** The page steps through the clip off screen, one frame at a time, and shrinks each frame to a grid of about 128 by 72 colours.
2. **Find.** Under WCAG 2.2, a clip fails if a large enough area flashes more than three times in any one second. The page looks for changes in brightness of 10% or more, and for changes to or from strong red. It tries every position of the 10-degree field of view the rule describes.
3. **Calm.** Where a clip fails, the page mixes each spot with its own recent average. It starts gently and gets stronger only where the clip still fails.
4. **Check again.** It records the calmer copy, opens the finished file and runs the same check on it. You only get the copy if it passes.

You only ever see still pictures of the original.

![The calmer copy, shown after it passed the check](docs/calmer.jpg)

## Tests

We set the pass marks before writing any code.

| Pass mark | Result |
|---|---|
| Right answer on at least 24 clips built to sit either side of each limit | Pass, 29 of 29 |
| Every failing clip passes after repair, and passing clips are left alone | Pass, 15 of 15, plus 241 of 241 failing clips among 300 random ones |
| The repair leaves the rest of the clip alone | Pass. A test checks that frames and areas away from the flicker are untouched |
| A real exported file passes when it is loaded back | Pass, 5 of 5: two video files with sound and the three failing samples. Recorded by hand in one Chromium browser ([results/browser.json](results/browser.json)) |

We also compared our answers with nine test videos from EA's open-source checker, IRIS. The verdict matched on all nine, and so did the number of brightness changes. Red counts differ on two clips because IRIS uses an older definition of a red flash.

`node bench/check.mjs` and `node bench/iris.mjs FOLDER` reproduce these. Results are in [`results/`](results).

**What the tests caught.** IRIS's 3-flashes-a-second video beat our first repair. The running average was so quick that it flickered as well, and each fix pushed the problem further along the clip. We slowed the average and now calm the whole run of flicker at once.

## What it can't promise

- **It is not a medical device.** A clip can pass the limit and still trigger a seizure in someone.
- **It doesn't check patterns.** Bold stripes and moving patterns can also trigger seizures.
- **It uses the WCAG limit only.** Broadcasters use stricter tests that also cover long stretches of slower flashing.
- **It assumes a normal screen at a normal distance.** A clip that fills your view, as in VR or very close up, can be riskier.
- **It reads the first 30 seconds** of a longer clip, and at most 60 frames a second.
- **We only tested it in Chromium.** Use a recent Chrome or Edge. GIFs need a browser with ImageDecoder.

## What already exists

Checking for flashes is not new. PEAT, IRIS, the Harding test and online checkers do it. Our addition is the whole path for someone at risk: nothing dangerous is shown, the clip can be repaired, the repaired file is checked, and nothing is uploaded.

Claude and OpenAI Codex wrote the code. See [DISCLOSURES.md](DISCLOSURES.md). MIT licence.
