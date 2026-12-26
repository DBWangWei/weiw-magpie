# Magpie plugins

## Use the timer

The timer starts at 25 minutes. Click its play button or press **P** to start, pause or resume. The chevron and **Shift+P** open the details window. Choose a phase, reset the current interval or skip it there. Escape closes the window. A skipped focus session earns no credit.

A short break lasts five minutes. Every fourth completed focus session earns a 15-minute break. By default the next interval waits for you. Change any of these values under **Settings → Plugins → Pomodoro**. You can also search Settings for “focus” or “break”. A change to the current duration applies immediately to a fresh timer. A running or paused timer retains its original duration until reset or the next interval.

The timer saves its deadline when it starts and its exact remaining time on pause. The completed count is cumulative in this browser. Returning after a long absence credits at most the one running focus session. Auto-start works when the reader is visible and the timer checks the deadline within five seconds of expiry. A hidden or sleeping tab waits for you to start the next interval.

## Control a plugin from the host

The standalone page provides `window.ReaderPlugins`. Plugin code uses the same JavaScript context as the reader. **Bundle only code you trust.** Extensions can access the document and its local data. This offline reader has no separate extension process or public gallery.

```js
const host = window.ReaderPlugins
host.settings()                         // Current settings and editor metadata
host.commands()                         // Entries in Settings → Plugins
host.setSetting('pomodoro.focus', 35)
host.run('pomodoro.start')
host.run('pomodoro.status')              // phase, running, remainingMs, spanMs, completed
host.run('pomodoro.pause')
host.run('pomodoro.details')
```

Other timer actions are `pomodoro.toggle`, `pomodoro.reset` and `pomodoro.skip`. The possible phases are `focus`, `short` and `long`. Timer setting keys are `pomodoro.focus`, `pomodoro.short`, `pomodoro.long`, `pomodoro.rounds` and `pomodoro.autoStart`. Durations use minutes. The last option is boolean.

## Study tools

Use **G** for time, streaks and badges. Select a passage and press **K** to turn it into a flashcard. **Shift+K** opens the due queue. To try a second course, open **Flashcards → Library → Add search workshop**.

```js
const reader = window.ReaderPlugins
reader.run('progress.status')
reader.setSetting('flashcards.retention', 92)
await reader.run('flashcards.getStatistics')
reader.run('flashcards.reviewCurrentSlide')
```

## Add a plugin

The following complete example adds a button that remembers the slide and step you want to revisit. It also adds a shortcut, a menu command and a searchable preference.

```js
const removeBookmark = window.ReaderPlugins.register({
  apiVersion: 1,
  id: 'bookmark',
  title: 'Bookmark',
  settings: {
    includeStep: {
      label: 'Include the current step',
      description: 'Keep the reveal number with the saved slide.',
      type: 'boolean',
      default: true
    }
  },
  commands: {
    save: { label: 'Bookmark this slide', shortcut: 'J' },
    read: { label: 'Read the saved location', menu: false }
  }
}, ctx => {
  const button = document.createElement('button')
  button.textContent = 'Save'
  button.title = 'Bookmark this slide (J)'
  button.onclick = () => ctx.run('bookmark.save')
  ctx.toolbar.append(button)

  function save() {
    const { slide, step, title } = ctx.lesson()
    const point = { slide, title }
    if (ctx.setting('includeStep')) point.step = step
    if (ctx.save(point)) ctx.notice('Saved slide ' + slide)
    return point
  }
  return { save, read: () => ctx.load(null) }
})

window.ReaderPlugins.run('bookmark.save')
window.ReaderPlugins.run('bookmark.read')
```

Run the example once after the reader loads. To keep a plugin across reloads, include its code in a local script after the host in the reader build. A temporary registration lasts for this page instance. For development, `removeBookmark()` or `ReaderPlugins.unregister('bookmark')` removes its UI, actions, shortcuts and subscriptions. Unloading preserves saved user data.

## Protocol v1

A manifest is plain data. Each plugin, command and preference key starts with a lowercase ASCII letter and may include letters, digits and hyphens. The host qualifies member names as `pluginId.key`. Activation is synchronous and returns a dictionary of functions keyed by command. `run(id, ...args)` returns the handler's result, including a promise if it returns one.

| Extension point | Behavior |
| --- | --- |
| `commands` | A label adds the action to the central menu. Set `menu: false` for programmatic calls only. An optional shortcut is an uppercase letter like `J` or `Shift+J`. The host rejects collisions and ignores keys while typing or using a dialog. |
| `settings` | Each field needs a label, type and default. Description is optional. Types are `boolean`, `text`, `number` with optional min, max and step, and `select` with an array of string-valued `{value, label}` options. Number steps default to one. |
| `ctx.toolbar`, `ctx.overlay` | Append a compact header control or your own dialog. Scope styles under the plugin's element. The host removes both containers on disposal. |
| `ctx.run(id, ...args)` | Call any installed plugin by fully qualified command ID. |
| `ctx.setting(key)`, `ctx.setSetting(key, value)` | Read or change this plugin's preference by its local key. Validation and storage are shared with the Settings dialog. |
| `ctx.onSetting((key, value) => ...)` | React to preference changes. Invalid values throw without changing the saved value. |
| `ctx.lesson()`, `ctx.onLesson(snapshot => ...)` | Read or observe the current lesson. A snapshot contains pageId, slide number, title, one-based step, zero-based main narration cue, language and playback state. Synchronous updates are combined. |
| `ctx.load(fallback)`, `ctx.save(data)` | Read and replace one JSON state record per plugin. Saving returns a boolean. Background tasks that show storage status themselves can use `ctx.save(data, {quiet:true})`. Preferences are stored separately. |
| `ctx.openSettings()`, `ctx.notice(text)`, `ctx.icon(name, size)` | Open plugin settings, post a short message or obtain an existing reader icon as an SVG string. |
| `ctx.selection()`, `ctx.addSelectionAction(label, title, fn)` | Read the selected quotation or offer an action beside the note tools. |
| `ctx.goToSource(source)` | Follow the captured slide, reveal and cue back to the passage. |
| `ctx.beginStudy()` | Pause speech and dismiss the selection toolbar. |
| `ctx.publish(name, data)`, `ctx.onEvent(name, fn)` | Dispatch a namespaced event or subscribe to a full name such as `pomodoro.completed`. Payloads are copied. |
| `ctx.signal` | Use as the signal for event listeners. Release timers and other resources on its abort event. |

Browser storage is local to the current browsing context and subject to browser restrictions on local files. Moving the HTML, changing browser profiles or opening a private window can change what is available. Concurrent tabs have independent running timers. Use one tab for a session. Flashcards can use the local SQLite companion across courses. Use the Library tab to transfer a backup between devices.

## Verification

In the source project run `node test/plugin-browser.mjs` from the reader directory. The offline test exercises timing, reloads, dialog and keyboard behavior, and registration and removal of another plugin in Chromium and WebKit. It advances a controlled clock to test deadlines without waiting through a study session.
