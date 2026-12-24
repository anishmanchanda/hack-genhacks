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
2. **Find.** Under WCAG 2.2, a clip fails if a large enough area flashes more than three times in any one second. The page looks for changes in brightness of 10% or more, and for changes to or from strong red. It slides the 10-degree field of view the rule describes across the whole picture.
3. **Calm.** Where a clip fails, the page mixes each spot with its own recent average. It starts gently and gets stronger only where the clip still fails.
4. **Check again.** It records the calmer copy, opens the finished file and runs the same check on it. You only get the copy if it passes.

You only ever see still pictures of the original.

![The calmer copy, shown after it passed the check](docs/calmer.jpg)

## Tests

We set the pass marks before writing any code.

| Pass mark | Result |
|---|---|
| Right answer on at least 24 clips built to sit either side of each limit | Pass, 35 of 35 |
| Every failing clip passes after repair, and passing clips are left alone | Pass, 18 of 18, plus 241 of 241 failing clips among 300 random ones, judged by our own checker |
| The repair leaves the rest of the clip alone | Pass. A test checks that frames and areas away from the flicker are untouched |
| A real exported file passes when it is loaded back | Pass, 6 of 6: two video files with sound, a GIF and the three failing samples. Recorded by hand in one Chromium browser ([results/browser.json](results/browser.json)) |

We also compared our answers with the ones EA publishes for nine test videos from its open-source checker, IRIS. We agreed on the three-flashes rule for all nine, though only two of them break it, and neither has red flashes. IRIS also fails clips that flash slowly for a long time. WCAG allows that, so our page passes such a clip but warns about it. That check matched on all seven videos where IRIS recorded it.

`node bench/check.mjs` and `node bench/iris.mjs FOLDER` reproduce these. Results are in [`results/`](results).

**What the tests caught.** IRIS's 3-flashes-a-second video beat our first repair. The running average was so quick that it flickered as well, and each fix pushed the problem further along the clip. We slowed the average and now calm the whole run of flicker at once.

## What it can't promise

- **It is not a medical device.** A clip can pass the limit and still trigger a seizure in someone.
- **It doesn't check patterns.** Bold stripes and moving patterns can also trigger seizures.
- **It is not a broadcast test.** Its verdict uses the WCAG limit. It warns about long, slow flashing but doesn't fail it.
- **The copy is lower quality.** It is recorded again, with its long side at most 854 pixels.
- **It assumes a normal screen at a normal distance.** A clip that fills your view, as in VR or very close up, can be riskier.
- **It reads the first 30 seconds** of a longer clip, and at most 60 frames a second.
- **We only tested it in Chromium.** Use a recent Chrome or Edge. GIFs need a browser with ImageDecoder.

## What already exists

Neither checking nor softening flashes is new. PEAT, IRIS, the Harding test and online checkers find them. [Apple devices](https://support.apple.com/guide/iphone/customize-onscreen-motion-iph0b691d3ed/ios) can dim them in supported media, and FFmpeg has a filter that reduces them. We put the steps together in one page for the person at risk: the original is never played, the copy is checked before it is shown, and nothing is uploaded.

Claude and OpenAI Codex wrote the code. See [DISCLOSURES.md](DISCLOSURES.md). MIT licence.
