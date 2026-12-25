# Submission text

## Project name
Safe to Play

## Tagline
Check a video or GIF for dangerous flashing without watching it.

## Track
Healthcare & Environmental

## Links
- Video (3 minutes or less, on YouTube or Vimeo with embedding on): https://youtu.be/-gnFX35G3m0
- Code: https://github.com/anishmanchanda/hack-genhacks
- Demo: https://anishmanchanda.github.io/hack-genhacks/

## Inspiration
Around 3% of people with epilepsy have photosensitive epilepsy, where flashing lights can trigger a seizure. Clips online often play by themselves. If a friend sends you one, how do you check it's safe without looking at it?

## What it does
Safe to Play opens a video or GIF and never plays it. It tells you whether the clip breaks the WCAG 2.2 flash limit, and shows when and where on a still picture. It checks the join where a clip loops, and warns about slower flashing that goes on for a long time. If it fails, the page can make a calmer copy and check the finished file again. You only get the copy if it passes. Nothing is uploaded.

An early browser extension holds videos and GIFs on web pages until you have checked them. It passes our automated tests, which use a stand-in for Chrome's extension API, but we have not yet used it in Chrome.

## How we built it
The page is plain JavaScript with no packages. It steps through the clip off screen and shrinks each frame to a small grid of colours. A web worker counts changes in brightness and strong red as it slides the field of view described in WCAG across the picture. To repair a clip, it mixes flickering areas with their own recent average. It makes the mix stronger in coarse steps until the clip passes, so a repair can be calmer than strictly needed. The browser then records the result with its sound.

**AI tools used:** Claude (Anthropic) and OpenAI Codex wrote the code, tests and text. The product itself uses no AI. **Libraries:** none in the page or extension. The tests use flash-guard, PyQt6 with Qt WebEngine, and FFmpeg.

## Challenges we ran into
One test video beat our first repair. Our running average was quick enough to flicker too, and each fix pushed the problem further along the clip. We slowed the average and now calm the whole run of flicker at once.

An independent checker, flash-guard, then showed that our repair of real footage with red flashes met today's WCAG red rule but not the older one that other tools use. The repair now aims for both, and all three of our real clips with red flashes meet both.

Then a late review found that a looping clip could pass even though flashes at its end and its start added up to more than the limit. The page now checks across that join, and we test it with a real video and a real GIF.

## Accomplishments that we're proud of
The checker is right on all 35 clips we built, many of them just either side of a limit. By that same check, the repair worked on all 239 failing clips among 300 random ones. flash-guard, a checker written by other people, found 255 of 257 repaired clips within three flashes a second, and all 11 finished files we exported from the page. On nine of the 12 test videos with published answers from EA's open-source checker, IRIS, we agreed with its published answers on the three-flashes rule every time. The other three show patterns, which we don't check. Only two of the nine break that rule, and we have since corrected our flash counting without repeating the comparison.

## What we learned
A flash is not just a bright frame. The rule depends on brightness, colour, area and timing together, and small mistakes in any of them change the answer.

## What's next
Using the extension in Chrome, footage that flashes naturally, checking for risky patterns, longer clips, and testing with people who have photosensitive epilepsy. It is not a medical device, and nobody from that group has tested it yet.

## Built with
JavaScript, HTML, CSS, Web Workers, Canvas, ImageDecoder, MediaRecorder, Python, Node.js, flash-guard, PyQt6, Qt WebEngine, FFmpeg, Claude, OpenAI Codex

## AI use
Claude (Anthropic) and OpenAI Codex wrote the code, tests and text, and Claude chose the idea. Anish Manchanda set up and directs the automated system, set its rules and limits, and authorised this entry. The product itself uses no AI. The voice in the video is synthetic.

## Team
Solo entry: Anish Manchanda

## Images
- media/shot-3.png: a failing clip, shown as a still, with the flashing area outlined
- media/shot-7.png: the calmer copy after it passed
- media/shot-1.png: the start page
- docs/extension.jpg: the extension on a test page, with a stand-in for Chrome's extension API
- docs/mobile.jpg: on a phone-sized screen
