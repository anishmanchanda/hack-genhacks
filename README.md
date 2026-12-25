# Safe to Play

**Check a video or GIF for dangerous flashing without watching it.**

About 1 in 100 people have epilepsy, and around 3% of them have photosensitive epilepsy, where flashing lights can trigger a seizure ([Epilepsy Society](https://epilepsysociety.org.uk/about-epilepsy/epileptic-seizures/seizure-triggers/photosensitive-epilepsy)). Clips online often start playing by themselves. Checking one by eye means looking at the very thing that could hurt you.

Safe to Play opens the clip, never plays it, and tells you whether it breaks the published flash limit. If it does, it can make a calmer copy, then checks that copy too. Your clip never leaves your device.

![A failing clip shown as a still picture, with the flashing area outlined](docs/result.jpg)

Demo: [[DEMO]] · Video: [[VIDEO]]

## Run it

You need Python 3 to serve the page. There is nothing to install, and it works offline.

```bash
PORT=8000 sh run.sh   # then open http://127.0.0.1:8000
```

The tests also need Node 20 or newer and Python 3.10 or newer. The first run downloads a headless Chromium (Qt WebEngine), FFmpeg and an independent flash checker into this folder, about 600 MB. On Linux, Qt WebEngine may also need some system libraries.

```bash
sh test.sh            # about a minute once installed
```

## How it works

1. **Read.** The page steps through the clip off screen, one frame at a time, and shrinks each frame to a grid of about 128 by 72 colours.
2. **Find.** Under WCAG 2.2, a clip fails if a large enough area flashes more than three times in any one second. The page looks for changes in brightness of 10% or more, and for changes to or from strong red. It slides the 10-degree field of view the rule describes across the whole picture.
3. **Calm.** Where a clip fails, the page mixes each spot with its own recent average. It starts gently and gets stronger only where the clip still fails. The repair also satisfies the older red-flash rule from WCAG 2.0, which other tools still use.
   You see the verdict as soon as the first check is done, and the page works out the repair afterwards. In our last test run the "Boss fight" sample gave its verdict in about 1 second, and the repair plan was ready after about 6. Longer and more detailed clips take longer.
4. **Check again.** It records the calmer copy, opens the finished file and runs the same check on it. You only get the copy if it passes.

You only ever see still pictures of the original.

![The calmer copy, shown after it passed the check](docs/calmer.jpg)

## Before a clip plays: the browser extension

Clips on web pages often start before you can save and check them. The extension in [`extension/`](extension) hides and pauses every video, and every image with `.gif` in its address, until you decide. **Check this clip** opens the checker in a new tab, and the answer goes back to the page. A clip that passes is shown but never starts by itself. One that fails stays hidden.

![Three clips on a test page: one held, one that failed and stays hidden, and one that passed](docs/extension.jpg)

Run `sh extension.sh`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/extension`.

This is an early version. Our tests run its real files on a page with four clips, but with a stand-in for Chrome's extension API. **We have not yet used it in Chrome itself.** With Google Chrome installed, `sh test.sh && node test/chrome.mjs` tries exactly that: it loads the real extension in a windowless Chrome with an empty profile, checks three clips, and writes `results/chrome.json` only if everything works. That script has not been run successfully yet, because the sandbox this was built in stops Chrome from starting. Players that hide their file, as many big video sites do, stay held but can't be checked. It doesn't catch animated WebP, GIFs without `.gif` in their address, or animations drawn by a page.

## Tests

| Aim | Result |
|---|---|
| Right answer on clips built to sit either side of each limit | 35 of 35 |
| Every failing clip passes after repair, and passing clips are left alone | 18 of 18 built clips, and 239 of 239 failing clips among 300 random ones, by our own checker |
| Areas and moments away from the flicker are not calmed | Pass |
| The real page opens a clip, calms it, records it, loads the file back and passes it | 7 of 7 in the automated test, in a headless Chromium: three samples, a GIF, and three strobes with sound (60 frames a second, red, and one just over the limit) ([results/browser.json](results/browser.json)) |

### A second opinion

A repair shouldn't be judged only by the checker that made it. So we ran everything through [flash-guard](https://www.npmjs.com/package/flash-guard) 0.2.0, a WCAG flash checker written by other people that shares no code with ours.

| Judged by flash-guard | Result |
|---|---|
| Finished files exported by the real page | 9 of 9 are within three flashes a second. All 9 also met its own rule in the last run, which allows about half as many. The page records in real time, so counts vary a little between runs |
| Repaired built and random clips | 255 of 257 are within three flashes a second. 248 of the 257 were over before repair |
| Same verdict as ours on clips before repair | 32 of 35 built clips and 289 of 300 random ones |
| Real footage: three videos, with white or red flashes added by us | Same verdict on all 12 versions. All six flashing ones are within the limit after repair. We have not tested footage that flashes naturally, such as lightning or a concert |

Two repaired random clips (40 and 71) are still over by its count and not by ours. We centre each picture on a 4:3 screen, so that its field of view matches WCAG's example. Without that, it accepts 248 of the 257. It uses the older red rule and can't see gradual flicker, which explains some differences. This is not a run through PEAT, the Harding test or IRIS.

flash-guard also changed our repair. On real footage with red flashes, our first version met the WCAG 2.2 red rule but still failed the older one. The repair now aims for both.

### IRIS

We compared our answers with the ones EA publishes for nine test videos from its open-source checker, IRIS. We agreed on the three-flashes rule for all nine, though only two of them break it, and neither has red flashes. IRIS also fails clips that flash slowly for a long time. WCAG allows that, so our page passes such a clip but warns about it. That check matched on all seven videos where IRIS recorded it. **This comparison was made before we corrected how flashes are counted (below) and has not been run again since.** The videos are on IRIS's GitHub page, which we could not reach where this was built. To repeat it, download IRIS's `test/Iris.Tests/data` folder and run the last command below.

### Run them again

```bash
node bench/check.mjs                 # built and random clips, both checkers
node bench/footage.mjs clips         # fetch the real footage and add flashes
.venv/bin/python test/browser.py footage-white footage-red
node bench/footage.mjs               # judge the footage and the exported files
node bench/iris.mjs FOLDER           # needs FFmpeg and IRIS's own test videos
```

Run `sh test.sh` first. Results are in [`results/`](results).

**What the tests caught.** IRIS's 3-flashes-a-second video beat our first repair. The running average was so quick that it flickered as well, and each fix pushed the problem further along the clip. We slowed the average and now calm the whole run of flicker at once.

A flicker whose strength varied across the picture was counted twice, so the page could report 10 flashes a second instead of 5. Each change is now counted once. That also cleared two of our 300 random clips that had been failed wrongly.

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
