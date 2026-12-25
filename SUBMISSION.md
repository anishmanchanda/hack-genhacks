# Submission text

## Project name
Safe to Play

## Tagline
Check a video or GIF for dangerous flashing without watching it.

## Track
Healthcare & Environmental

## Links
- Video (3 minutes or less, on YouTube or Vimeo with embedding on): [[VIDEO]]
- Code: [[REPO]]
- Demo: [[DEMO]]

## Inspiration
Around 3% of people with epilepsy have photosensitive epilepsy, where flashing lights can trigger a seizure. Clips online often play by themselves. If a friend sends you one, how do you check it's safe without looking at it?

## What it does
Safe to Play opens a video or GIF and never plays it. It tells you whether the clip breaks the WCAG 2.2 flash limit, and shows when and where on a still picture. It also warns about slower flashing that goes on for a long time. If it fails, the page can make a calmer copy and check the finished file again. You only get the copy if it passes. Nothing is uploaded.

An early browser extension holds videos and GIFs on web pages until you have checked them. It passes our automated tests, which use a stand-in for Chrome's extension API, but we have not yet used it in Chrome.

## How we built it
The page is plain JavaScript with no packages. It steps through the clip off screen and shrinks each frame to a small grid of colours. A web worker counts changes in brightness and strong red as it slides the field of view described in WCAG across the picture. To repair a clip, it mixes flickering areas with their own recent average. It makes the mix stronger in coarse steps until the clip passes, so a repair can be calmer than strictly needed. The browser then records the result with its sound.

**AI tools used:** Claude (Anthropic) and OpenAI Codex wrote the code, tests and text. The product itself uses no AI. **Libraries:** none in the page or extension. The tests use flash-guard, PyQt6 with Qt WebEngine, and FFmpeg.

## Challenges we ran into
One test video beat our first repair. Our running average was quick enough to flicker too, and each fix pushed the problem further along the clip. We slowed the average and now calm the whole run of flicker at once.

An independent checker, flash-guard, then showed that our repair of real footage with red flashes met today's WCAG red rule but not the older one that other tools use. The repair now meets both.

## Accomplishments that we're proud of
The checker is right on all 35 clips built to sit either side of each limit. By that same check, the repair worked on all 239 failing clips among 300 random ones. flash-guard, a checker written by other people, found 255 of 257 repaired clips within three flashes a second, and all nine finished files we exported from the page. On nine test videos from EA's open-source checker, IRIS, we agreed with its published answers on the three-flashes rule every time. Only two of the nine break that rule, and we have since corrected our flash counting without repeating the comparison.

## What we learned
A flash is not just a bright frame. The rule depends on brightness, colour, area and timing together, and small mistakes in any of them change the answer.

## What's next
Using the extension in Chrome, footage that flashes naturally, checking for risky patterns, longer clips, and testing with people who have photosensitive epilepsy. It is not a medical device, and nobody from that group has tested it yet.

## Images
- docs/start.jpg: the start page
- docs/result.jpg: a failing clip, shown as a still
- docs/calmer.jpg: the calmer copy after it passed
- docs/mobile.jpg: on a phone-sized screen
- docs/extension.jpg: the extension on a test page

## Video script (about 2 minutes)
**Safety: never show an original clip playing. Film only stills and calmer copies that passed.**
1. **0:00** Open the page. Say: "A friend sends you a clip. If flashing lights can give you a seizure, how do you check it's safe, without looking at it?"
2. **0:14** Say: "Safe to Play opens the clip but never plays it. Nothing is uploaded."
3. **0:22** Choose the sample "Boss fight". Say: "It reads every frame off screen."
4. **0:32** Show the result and read out the sentence under it. Point at the outline. Say: "This is a still picture. The outline shows where it flashes."
5. **0:48** Point at the chart. Say: "The limit is three flashes in a second. These striped bars are over it."
6. **1:00** Press **Make a calmer copy** (this takes about 20 seconds; cut the wait and say so on screen). Say: "It softens only the parts that flicker, and only as much as it has to. Then it checks the finished file again."
7. **1:18** When it passes, press play on the calmer copy. Say: "This copy passed the same check, so now it's shown."
8. **Only if `node test/chrome.mjs` has passed:** show the extension in Chrome on a page with clips, all of them held. Press **Check this clip** on one that passes. Say: "The extension holds clips until you've checked them." Otherwise skip this step.
9. **1:32** Scroll to "How we tested it". Say: "We tested it on 35 clips built around the limits and 300 random ones. A checker written by other people found all nine finished files we exported within the limit."
10. **1:46** Scroll to "What it can't promise". Say: "It isn't a medical device, and it doesn't check striped patterns yet. But it means the first person to see a dangerous clip doesn't have to be the person it could hurt."
