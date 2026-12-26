# Building a Magpie lesson

Run `npm ci` once in a checkout with Node.js 24.2 or later. Edit the sources below, run `npm run build`, then open the new `index.html`. Treat the HTML as generated output. The build reads no remote assets.

## Trace a passage

The first slide is `p01`. Its first step contains a label and three passages. The second passage defines marginal gain. Its first English words are “A home with two nearby stops” and it has global cue number 1.

| File | What to edit |
| --- | --- |
| [lesson.mjs](../src/lesson.mjs) | Titles and ordered steps. The first string in a step is its label. Each following string is a passage. |
| [narration.mjs](../src/narration.mjs) | One English and Mandarin pair per passage, in the same order. |
| [slides.mjs](../src/slides.mjs) | Slide markup, interactive state and a selector for each spoken passage. `mountSlide` returns a function that draws a reveal. Its callback reports a step selected inside the slide. |
| [demo.css](../src/demo.css) | Layout for the 1440 × 760 slide canvas and styles for `[data-speaking]`. |
| [advanced.mjs](../src/advanced.mjs) | Tab titles, paragraphs and the corresponding English and Mandarin lines. Match these to `targets.tabs`. |
| [course.mjs](../src/flashcards/course.mjs) | Practice prompts, concepts, goals, routes and quotations anchored to the lesson. Slide and step count from one. Cue numbers count from zero. |

The [builder](../src/build.mjs) renders inline math, checks cue counts, bundles flashcards and embeds the fonts, styles, scripts and icon. The [reader](../src/reader.js) draws a step before finding the element to highlight. A slide can therefore replace part of its diagram when the selection changes. Narration uses speech events to drive highlights. The progress bar estimates duration for browser voices.

The example is an authored lesson. For a different course, supply its slide renderers, paired passages and review material. Update the lesson title in the shell and outline, the search hint, course-specific source links and the demo tests together. Bundle only trusted lesson markup and JavaScript.

## Optional recorded narration

The standard build uses browser speech. To include your own synchronized tracks, prepare a local `audio/` directory with `en.mp3`, `zh.mp3`, `en.json` and `zh.json`. Each JSON file is an array of cue boundaries in seconds. Start at zero, increase strictly, and finish with the duration of that language’s track. For this lesson, 42 cues require 43 numbers.

```sh
npm run build -- --audio ./audio
```

Open `dist/magpie.html`. Mandarin advanced paragraphs can also use `extra-0.mp3` through `extra-19.mp3` in page, tab and paragraph order. Missing advanced clips use browser speech. The audio directory and recorded build are ignored by Git. Anyone with the recorded HTML can extract its audio.

### Optional local speech cache

Give each lesson a distinct, stable `magpie-course` meta value in [the template](../src/shell.html). Retain it through revisions and renames so pins and cleanup stay attached to the lesson. The local server derives the spoken text from the built lesson. Main passages use their cue index. Advanced passages follow those indices in page, tab and paragraph order. Text and synthesis settings determine audio reuse independently of the course ID. Set `MAGPIE_DATA_DIR` to change the parent directory of the local cache. Keep the directory private, as recordings may contain unpublished material.

## Check changes

`npm test` covers the model, scheduling, concept relationships, quotation anchors, SQLite and activity tracking. Install the browsers with `npx playwright install chromium webkit` and run `npm run test:browser` to exercise the finished reader. The suite supplies deterministic speech callbacks for highlight checks. Listen with your own installed voices to judge pronunciation and pacing.
