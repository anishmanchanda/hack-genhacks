# Disclosures

**AI assistance.** Claude (Anthropic) and OpenAI Codex wrote the code, tests and text in this repository. Claude chose the idea, set the pass marks, wrote the flash checker and repair (`src/flash.js`) and the tests, and reviewed and tested the page. Codex built the page, the sample scenes and the video handling from Claude's written specification.

**AI in the product.** None. The page measures brightness and colour. It uses no trained model and no outside service.

**Earlier work.** None. Everything was written for GenHacks, starting on 25 December 2026.

**Libraries.** None in the page. Tests use Node's built-in test runner. The IRIS comparison also needs FFmpeg.

**Rules used.** The flash limits come from [WCAG 2.2](https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds) (W3C).

**Test data.** Our own clips are drawn by code. We compared our answers with the test videos and expected results published by [EA's IRIS project](https://github.com/electronicarts/IRIS) (BSD 3-Clause). No IRIS code or video is included here, only our comparison in `results/iris.json`. We learned the rule for long, slow flashing from IRIS's documentation and wrote our own version.

**Not tested.** No person with epilepsy, clinician or accessibility specialist has tested this.

**Licence.** MIT, see `LICENSE`.
