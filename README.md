<p align="center">
  <img src="assets/magpie-icon.png" width="124" height="124" alt="Two blue magpie feathers and two river stones form an M">
</p>

<h1 align="center">weiw-magpie</h1>

<p align="center">
  Read a slide, hear the explanation in English or Mandarin, and practice the idea later.
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/DBWangWei/weiw-magpie/main/index.html">Download the reader</a> ·
  <a href="docs/library.md">Learning library</a> ·
  <a href="docs/plugins.md">Plugin guide</a> ·
  <a href="docs/authoring.md">Build a lesson</a>
</p>

![Magpie in sepia, showing six homes on a street and a synchronized explanation of greedy selection](docs/reader.png)

## Try it

Save [index.html](https://raw.githubusercontent.com/DBWangWei/weiw-magpie/main/index.html) to your computer and open it in a recent browser. If you see source code, use **Save Link As** on the link. The file includes the lesson, diagrams, fonts, math, and study tools. No account or package installation is needed.

**Which two bus stops should a town build?** Start with the six houses in the diagram. Click **Add Middle**, then choose **Then West** or **Then East**. Compare your result with **Compare best pair**. The next four slides explain why a greedy choice can miss the best pair and how to bound the loss.

- Press **V** to listen. The diagram and the passage light up together. **L** switches between English and Mandarin at the same point. **C** toggles captions. Choose installed voices in Settings. For offline speech, select a local voice for each language.
- Drag the divider, choose **Slides only** or **Text only**, and click **Both** to restore the split. In presentation mode, **N** opens the matching text over the slide.
- Select a phrase to highlight it in one of four colors, add a note or create a flashcard. **B** shows conversations in the margin. **H** opens the dockable notebook.
- Try **Shift+K** for practice. The lesson has 24 cards. In **Flashcards → Library**, add the five-card search workshop to explore the same idea in a different field.

## Keyboard guide

| What you want to do | Keys |
| --- | --- |
| Move by reveal or by slide | `←` `→` or `Shift` + arrow |
| Listen, switch language, toggle captions | `V` · `L` · `C` |
| Present, open floating text, dismiss | `Z` · `N` · `Esc` |
| Search or jump to slide 3 | `/` then `#3` |
| Slides, both panes, text | `[` · `\` · `]` |
| Switch reading mode or theme | `M` · `Y` |
| Adjust text from 50% to 300% | `−` · `+` · click the percentage to reset |
| Create a card or review due cards | `K` · `Shift+K` |
| Run the focus timer or see study progress | `P` · `G` |
| Find a setting or see all shortcuts | `,` · `?` |

## Keep one flashcard library on this computer

Opening the HTML directly saves cards in the browser when storage is available. For a shared local SQLite library, use Node.js **24.2 or newer** and run the following commands. The checkout already contains the reader and the companion uses Node’s built-in modules.

```sh
git clone https://github.com/DBWangWei/weiw-magpie.git
cd weiw-magpie
npm start
```

Open [127.0.0.1:45732](http://127.0.0.1:45732/) and leave the process running while you study. Stop it with **Ctrl+C**. The default database is `~/.weiw-magpie/learning.sqlite`. Set `MAGPIE_DATA_DIR` or `MAGPIE_PORT` to change the location or port.

**The browser and SQLite libraries are separate.** To move cards and review history, use **Library → Export backup** in the first copy and **Import library or course** in the second. Highlights, notes, preferences, and study time stay in the browser where you made them. The reader has no analytics endpoint. Some browser voices use an online speech service.

## Develop

```sh
npm ci
npm run build
npm test
npx playwright install chromium webkit
npm run test:browser
```

The [build guide](docs/authoring.md) maps the lesson, narration and slide targets to the generated page. The [plugin guide](docs/plugins.md) includes a working bookmark extension. The [library guide](docs/library.md) explains concept matching, prerequisite routes and scheduling.

The [Magpie icon](assets/magpie-1024.png) follows the ivory tiles and smooth stones of [Pigeon](https://github.com/DBWangWei/weiw-pigeon) and [Dolphin](https://github.com/DBWangWei/weiw-dolphin). The reader embeds KaTeX, DM Sans and Newsreader. Their license notices travel with the HTML file.
