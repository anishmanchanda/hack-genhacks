# Disclosures

**AI assistance.** Claude (Anthropic) and OpenAI Codex wrote the code, tests and text in this repository. Claude chose the idea, set the pass marks, wrote the extension, the flash checker and repair (`src/flash.js`) and the tests, and reviewed and tested the page. Codex built the page, the sample scenes and the video handling from Claude's written specification. Anish Manchanda set up and directs the automated system, set its rules and limits, and authorised this entry. The voice in the demo video is synthetic.

**AI in the product.** None. The page measures brightness and colour. It uses no trained model and no outside service.

**Earlier work.** None. Everything was written for GenHacks, starting on 25 December 2026.

**Libraries.** None in the page or the extension. Tests use Node's built-in test runner, [flash-guard](https://www.npmjs.com/package/flash-guard) (Unlicense) as an independent checker, PyQt6 and Qt WebEngine (GPL and LGPL) as a headless browser, and FFmpeg through imageio-ffmpeg. None of these are included here; `test.sh` downloads them.

**Rules used.** The flash limits come from [WCAG 2.2](https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds) (W3C).

**Test data.** Our own clips are drawn by code. The real footage is the sample data of the scikit-video package, including a clip of Big Buck Bunny (Blender Foundation). We added the flashes. The footage is downloaded, not included. We compared our answers with the test videos and expected results published by [EA's IRIS project](https://github.com/electronicarts/IRIS) (BSD 3-Clause). No IRIS code or video is included here, only our comparison in `results/iris.json`. We learned the rule for long, slow flashing from IRIS's documentation and wrote our own version.

**Not tested.** The extension has been tested with a stand-in for Chrome's extension API, not yet used in Chrome. The IRIS comparison was made before a correction to how flashes are counted. The flashes in our real footage were added by us; no naturally flashing footage has been tested. For clips over 30 seconds, only the first 30 are read and the join of a loop is not checked. No person with epilepsy, clinician or accessibility specialist has tested this.

**Licence.** MIT, see `LICENSE`.
