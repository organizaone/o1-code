# Changelog

All notable changes to o1-code are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## [0.60.0] - 2027-01-01

### Added

- `/pr-ready 128` takes a GitHub pull request to the point where you can merge it: it fixes the checks that
  failed, the conflicts and the review comments, and looks again after each push, for five rounds at most. It
  asks before sending, unless you allow it for that pull request, and it never merges.
- A `.o1-code/project.json` file can now say how to prepare the project, and how to run, test and build it. A
  worktree you create in the terminal then starts ready, for example with its dependencies installed, and
  `o1-code project test` runs the command you named `test`. o1-code shows the preparation and asks before it
  runs, and asks again when it changes. In the worktree of a pull request, it never runs by itself.
- You can change the keyboard shortcuts of the terminal, in `~/.o1-code/keybindings.json`. `/keybindings` lists
  the actions you can change, with the keys each one has now, and says when something in the file was ignored.
  The help screens and the hints show your keys. The keys that answer approvals, cancel and quit stay the same.
- `/allow` lets the last action that Auto mode blocked run one time. It shows the whole action and the reason,
  and asks before it runs; the next time, the action is checked again. Commands that delete files or destroy
  work, such as `git reset --hard`, have no shortcut.
- `/permissions` has a **Suggestions** tab with what you allowed by hand three times or more in the last 30 days
  in the project. Choose the ones o1-code may run without asking, and it creates the project rules. Nothing is
  created by itself, and a pattern that would allow too much, such as any `node` command, is never suggested:
  the exact command is offered instead.
- In the Web Shell, a scheduled task that opens a new session for each run can have its own permission (only
  read and report, edit files, or Auto mode) and can work in a new worktree each time, so it never touches the
  folder you are using. The three latest worktrees of each task are kept, and one with uncommitted changes is
  never deleted.
- A commit of the agent stops before it runs when it would save a credential, such as a GitHub or Stripe token or
  a private key. You see the file and the line, and the agent takes the value out. If it is not a secret, `/allow`
  accepts it in that project. The check runs on your computer, without the model.
- When a usage limit of your OrganizaOne account or plan stops a request for hours, `/auto-continue` sends it again
  by itself a few minutes after the limit resets. O1-Code has to stay open. If files of the project changed
  meanwhile, it waits for you.
- `/import` brings what you already have in Claude Code or Codex: skills, commands, agents, instructions and
  hooks. You see what exists and choose. Nothing is overwritten: a repeated name gets a number, and instructions
  go at the end of `AGENTS.md`. Hooks run by themselves, so you approve each one after seeing its command.
- When the agent notices work outside your request, such as dead code or a bug next to the one it fixed, it
  suggests a separate task instead of doing it. `/suggested` lists the suggestions and opens the one you choose
  in a new background session, in a new worktree if you prefer. `/suggested off` stops them.

### Fixed

- Plan mode no longer edits files when a permission rule allows edits, or through an agent that declares a mode
  of its own.
- In terminals that use the Kitty keyboard protocol, F3 no longer counts as Enter.

## [0.59.0] - 2027-01-01

### Added

- **O1-Code has a desktop app for Windows.** Download the installer from the release page; it needs no terminal
  and no Node.js. It opens ready for a conversation, and **File > Open Folder** opens a project. The app finds
  new versions by itself, downloads them and offers to restart.
- o1-code now reads Word, Excel and PowerPoint files (`.docx`, `.xlsx`, `.pptx`), with no other program
  installed. From a document it takes the headings, lists, tables, notes and comments; from a workbook, each
  sheet with its values and formulas; from a presentation, each slide with its speaker notes. It reads these
  files but does not edit them.
- o1-code now reads the text of PDF files on computers without `poppler`. Where `poppler` is installed, it is
  still the one used, and scanned PDFs, which hold only images, still need it.
- A `.worktreeinclude` file at the root of the project says which files that git ignores, such as `.env`, o1-code
  copies into each new worktree. It uses the same syntax as `.gitignore`.
- In the Web Shell, you can comment on the lines of the changes and send all the comments to the agent in one
  message. Drafts survive closing the page, and a comment whose code changed is marked before it goes.
- From any terminal, you can now follow and stop the sessions that o1-code keeps in the background.
  `o1-code sessions logs` shows what a session has been doing, `o1-code sessions attach` opens it there until you
  press Ctrl+], which leaves it running, and `o1-code sessions stop` ends it. `o1-code sessions ps` now shows
  each session's ID, title and state, with the ones waiting for your answer first.

### Changed

- Long base64 blocks and lines repeated in a row in a command's output now reach the model shortened, each with
  a note of how much was left out, so they no longer use up your tokens. The screen still shows the whole
  output, and it is also saved to a file the model can open. Hashes and code are not touched.
- When the model makes the same tool call three times in a row, o1-code now tells it so, and suggests using the
  result it already has or trying something else. Before, it heard nothing until the limit on repeated calls
  ended the reply, with the work unfinished. The limits themselves have not changed.

### Fixed

- `/agents`, and ← on an empty prompt, now open the list of sessions while the agent is responding. Before, they
  waited for the response to end, so you could not leave a session working and open another.
- In the browser, the Web Shell no longer shows the connection form for a moment when it opens already signed in.
- A conversation started in a worktree from the Web Shell now links the folders listed in
  `worktree.symlinkDirectories`, such as `node_modules`, as the terminal already did.
- When the worktree of a conversation is gone, the Web Shell says so instead of showing the changes of the main
  folder.

## [0.58.0] - 2027-01-01

### Added

- `O1CODE_UPDATES_DIR` keeps the updates of an npm installation in the folder you choose.
- The Web Shell speaks Brazilian Portuguese. It follows the language of the terminal, or the browser's when that
  is automatic, and changes without a reload.
- In the Web Shell, a running command shows its latest output and how long it has been running. Secrets in it
  are hidden, as in the final result.
- In the Web Shell, a message sent with Enter while o1-code works joins the turn in progress. Ctrl+Q leaves it
  for the next one.
- `o1-code serve status`, `start`, `stop` and `restart` inspect and control the server. `start --wait` returns
  when it answers, and `--json` is for scripts.
- The Web Shell says when a conversation is open in a terminal, keeps your message and offers to continue in a
  copy. An open page also shows the turns made in the terminal, and the list marks the conversations in use.

### Changed

- The Web Shell opens in about half the time over a slow connection, because its files are now sent compressed.
- In the Web Shell, an approval can be answered from the keyboard, and keys typed just before it appears do not
  answer it. The changes it shows have the real line numbers.
- `o1-code serve` reuses the server that is already running instead of starting another. To keep a separate one,
  for example under a service manager, pass `--port`.
- `o1-code serve --help` shows the everyday options; `--help-advanced` shows all of them.
- On a phone, the Web Shell shows the title of the conversation, gathers the actions in one menu and has larger
  buttons.
- The Web Shell settings are grouped by use, with plain descriptions, and the server status page starts with
  what matters most.
- The Web Shell follows the light or dark theme of the system while the theme is automatic, which is now the
  default there. Any theme set in `ui.theme` is honored.
- The approval modes have the same names in the Web Shell as in the terminal.

### Fixed

- Setting `O1CODE_HOME` no longer makes an npm installation start an older version. Updates now belong to the
  installation and live in `~/.o1-code/updates`, whatever the folder of your settings is. An installation first
  made with 0.57.2 or earlier needs one `npm install -g @organizaone/o1-code@latest` to get this.
- An open Web Shell page recovers by itself when `o1-code serve` restarts. It reopens the same conversation,
  keeps what you were writing and your place, returns what was not sent, and asks for a new access token only
  when it needs one.
- The Web Shell shows when it is trying the model provider again, and an error with the key leads to the
  provider screen.
- The same conversation can no longer be continued in two places at once, which lost messages. The terminal
  offers a copy, `-p` stops with an error, and the Web Shell and editors refuse the message until the
  conversation is free. `general.sessionWriterLock` turns this off.
- In the Web Shell, text typed while the first message opens a conversation is no longer lost.
- On an iPhone, the keyboard no longer covers the message box of the Web Shell.
- A conversation opened by its link shows its name at once, instead of "New session" for a few seconds.

### Security

- The Web Shell runs only its own scripts: one injected into the page is blocked. HTML previews run isolated,
  without network access.

## [0.57.2] - 2026-12-28

### Fixed

- With a PIN or password set, the screen that asks for it when o1-code starts, and `o1-code lock setup`, now
  paint the theme's background too in the full-screen layout, the default. They used the theme's text colors
  over the terminal's own background, so a light theme in a dark terminal, or the reverse, was hard to read.
- `o1-code lock setup` now uses the theme from your settings. It always used the dark theme's colors.

## [0.57.1] - 2026-12-28

### Changed

- The VS Code extension takes less than half the memory in a chat: about 270 MB instead of 580 MB after five
  messages, measured on a Mac with the o1-code processes behind the chat. Those processes use a little more
  processor time in exchange.
- The VS Code extension loads about four times faster when VS Code opens. It loaded all of o1-code's core on
  every start; it now loads only the parts it uses.
- The VS Code extension package is about 38% smaller on a Mac and has about 440 files instead of about 1,900.
  It leaves out files the extension never used and carries its own o1-code as a single compressed file,
  unpacked in under a second the first time a chat opens after an install or an update. It still needs no
  download.
- The extra o1-code process that the VS Code extension starts to check your sign-in now stops right after
  the check, so its `SessionEnd` hooks run when the chat opens, not when it closes. `/account` starts one for
  a moment.

### Fixed

- On Windows, `o1-code update` stopped with `EPERM: operation not permitted, rename` when an antivirus or
  another program still had a downloaded file open. It now tries again for a few seconds and then copies the
  files instead of moving the folder. The fix is in the updater itself, so a computer where the update fails
  needs one `npm install -g @organizaone/o1-code@latest` to get it.
- In `/sessions`, a session whose first message has several lines stays on one row of the list. Line breaks in
  it used to split the row and push the panel out of shape.
- `/sessions` no longer blinks every five seconds: the screen is redrawn only when something in it changed,
  without being cleared first.
- Typing the argument of a command such as `/rename` or `/cd` no longer flashes "Loading suggestions..." at
  each key, which hid the rows around the input and brought them back. The message appears only when the
  suggestions take longer than a fraction of a second.
- When the terminal disappears while a session is open, o1-code runs its exit cleanup, `SessionEnd` hooks
  included. On macOS, it could stop with an error before the cleanup.

## [0.57.0] - 2026-12-28

### Added

- In **Edit model list**, a row above the models selects all of them (`a`) or clears the selection (`x`). With
  a tab or a search open, selecting reaches only the models shown and the row says how many; clearing always
  reaches the whole list. The model in use stays checked in both cases.

### Changed

- `/model` looks like **Edit model list**: the search is in a box at the top, above the tabs, and ↑ from the
  first model or `/` goes to it. The position in the list shows below the details.
- In both screens, and in the model step of the sign-in, a blank row separates the tabs from the models. Short
  terminals drop it to keep room for the list.
- **Edit model list** opens on the model in use instead of the Custom field at the bottom.

## [0.56.0] - 2026-12-28

### Changed

- With the OrganizaOne gateway, next-step suggestions, tool labels, session titles and compaction start
  sooner. Before each of them, o1-code asked the gateway whether it accepts that kind of request, which took
  up to about 0.7 seconds; it now remembers the answer for five minutes. Limits and quota are still read
  fresh, and a blocked key still stops working at once.
- While an answer arrives, the spinner, the token counter, the elapsed time and the text now change together,
  every 80 ms, instead of each redrawing the terminal on its own. The terminal is redrawn about half as
  often, and the text comes in slightly larger pieces.
- On macOS and Linux, o1-code installed with npm no longer keeps every version it updated to, about 120 MB
  each. After an update, and at most once a day after a start, it deletes the old ones in the background. It
  keeps the current version, the one before it, those that were current in the last seven days and any version
  that an open session uses. While an `o1-code serve` started by an earlier release runs, nothing is deleted
  until you restart it. On Windows, old versions stay.
- o1-code runs as one process instead of three, so a session that starts directly, such as with `--resume` or
  `-m`, opens sooner and no longer keeps about 210 MB in idle copies. On Windows, and with Node before
  22.15, a project with a `.env` file, `env` values in the settings or `advanced.autoConfigureMemory` still
  uses a second process.

### Fixed

- With folder trust on, trusting a folder restarts the session when you start with plain `o1-code`. Before,
  the program closed.
- An invalid sandbox setting, such as `O1CODE_SANDBOX=foo`, reports its error once. Before, o1-code kept
  starting again with the same error.

## [0.55.0] - 2026-12-27

### Fixed

- In `/settings`, a setting that needs a restart and was reset with Ctrl+L stays reset when you change another
  setting before you press `r`. Before, the old value came back and was saved again. The reset also goes to
  the settings where you made it, user or workspace: after Tab, `r` applied it to the other ones.
- `ui.statusLine.hideContextIndicator: true` hides the context usage in the footer, as documented. Before, the
  footer showed `0% ctx` whenever the status line had nothing to show.
- The prompt for a secret setting of an extension shows its whole hint, "Enter sensitive value...". The cursor
  replaced the first letter.
- A commit message or a pull request text given as a heredoc inside `$(…)` is no longer refused when one of
  its lines starts like a command that a `Bash` rule denies. Text that goes to a shell is still checked.
- Two sessions that save settings at the same time keep both changes. Before, one of the changes was lost, and
  the file could be left missing or with invalid JSON.
- A session that saves settings, such as when you switch models, writes only what changed. Before, it could
  put back the old value of a setting, or drop a permission rule or an MCP server, that another session had
  saved.
- When a setting cannot be saved, o1-code says so and keeps the previous value. Before, the change could look
  saved and be gone on the next start.
- "Always allow" runs the approved command even when the rule cannot be saved. The rule then holds for the
  session, and a message says so.

### Security

- Some shell commands that write or delete a file, or start another program, were taken for commands that only
  read, and ran without asking, also in plan mode. The check now reads a command as the shell does, and asks
  when it cannot tell.
- An allow rule such as `Bash(npm test)` no longer covers the command when it starts by setting a variable
  known to change which program runs or to load code into it: `PATH`, `LD_PRELOAD`, `NODE_OPTIONS`,
  `PYTHONPATH`, `CC`, `MAKEFLAGS`, `PYTEST_ADDOPTS`, most `GIT_` variables and others of common tools. o1-code
  asks, and "Always allow" saves a rule for that exact command. Variables such as `NODE_ENV=test`, `CI=1` and
  most of your application's own change nothing; names that end like those of a tool, such as `_OPTS`,
  `_PLUGINS` or `_BIN`, ask too. Rules for every command work as before.
- `Read` deny and ask rules apply to the files named in `git diff`, `git log`, `git show`, `git blame`,
  `git grep` and `git cat-file`, also as `HEAD:file`. Before, git could show a file that a rule denied. The
  rules still do not see a file that the command does not name, as in `git diff` or `git log -p`, one matched
  by a pattern, or a name given on standard input.
- A project's `.o1-code/settings.json` with a trailing comma loads as any other. Before, o1-code took it for
  damaged and replaced it with an empty one; when that happened inside a session, such as on "Always allow",
  its deny rules and hooks were gone without a message.
- A project settings file that really is not valid JSON is replaced, with a copy and a warning, only at the
  start of a session in the terminal. At any other moment, and in `o1-code serve` and editors, the file stays
  as it is, and what you were saving is refused with the line and column to fix.
- Your own `settings.json` stays a link when it is a symbolic link, and the file it points to changes. Before,
  the link was replaced with a regular file. A project's settings file that a link takes out of the project is
  never written: a save to it is refused, and so is the reset at the start of a session.

## [0.54.0] - 2026-12-27

### Changed

- On providers you configure by URL, the next-step suggestion after each response sends a short transcript
  of the recent conversation, up to about 12,000 characters, instead of its last 40 entries with all the
  tool output. In long sessions, or with a fast model, those entries missed the provider's prompt cache
  and were charged in full. A short conversation on a model that runs without thinking still reads the
  cache, and `ui.enableCacheSharing` turns that off.
- Session files are smaller. The usage metrics saved in them no longer repeat the arguments of each tool
  call and the text of each answer, which o1-code never read back. The conversation itself is saved as
  before, and sessions from earlier versions still resume. The arguments of tool calls made inside a
  code-mode script are no longer in the file; the script itself is.
- The automatic memory cleanup moves the memories it merges or finds stale to a trash folder,
  `memory-trash/` next to the project's memory folder, instead of deleting them. It had no way to delete a
  file, so it could leave duplicates behind or empty a file and lose its content; it can no longer empty
  one. Each cleanup has a dated folder that keeps the original paths, so moving a file back restores it, and
  a message says how many memories were moved and where to. The earlier version of a memory the cleanup
  rewrites is kept there too, even when the cleanup fails or is cancelled. Pinned memories, links and files
  that changed during the cleanup stay in place, a cleanup that fails or is cancelled moves nothing, and the
  trash is never emptied automatically. `memory.enableManagedAutoDream` turns the cleanup off. `/dream` runs
  in the conversation and still deletes files directly.
- An idle session no longer runs git every 5 seconds to update the changed lines in the footer. After a
  minute in which you did not use the session and nothing ran in it, including background tasks, the
  count stops updating. It is read again as soon as you press a key, click, use the session by remote
  control, return to the terminal (where the terminal reports it) or switch branch. A branch switched
  in another terminal still appears within about 5 seconds.
- Sessions in VS Code, and in other editors that run o1-code directly, no longer make a model request
  after each response for a next-step suggestion that the editor never showed. The terminal and the Web
  Shell keep their suggestions. An editor extension that does show them must now declare it when it
  connects; the serve protocol page says how.
- On providers you configure by URL, a failing request is no longer repeated by two layers at once. With a
  persistent error 500 you see the error after 7 tries; it was 28 with the `openai` protocol and 21 with
  `anthropic`. HTTP 408 and 409 still get a few quick tries, and a `Retry-After` header is followed on 408,
  409, 429 and 5xx, up to 60 seconds except on 429 and 503. `maxRetries` no longer multiplies the tries of a
  turn. It still sets how many more rounds the turn gets while the provider answers 429 or 503, and the
  repeats of single requests, such as context compression, permission checks, session titles, prompt hooks
  and embeddings.
- `@{path}` in a custom command reads only files inside the workspace when the path is relative, as it
  already did for absolute paths, and `@{folder}` leaves out files that link to outside it. For a file
  elsewhere, add its folder with `/directory add`. `/learn` says so too when a video is outside, instead of
  treating the path as text.

### Fixed

- Browser pages on an origin allowed with `--allow-origin` can now make the `PUT` requests of
  `o1-code serve`, such as turning an extension on or off. The browser refused them before.
- In `/auth`, `Esc` while signing in to OrganizaOne or while using a device code goes back one step. It
  went back two, or left an empty dialog.
- Two quick arrow presses, or a held arrow, no longer lose a step in the lists that follow the highlighted
  row, such as the provider, theme and settings scope lists.
- A network failure or an error at the sign-in server no longer deletes the saved sign-in of an MCP server:
  only the server's answer that the sign-in is no longer valid does, and two renewals at the same time no
  longer lose it. MCP servers where o1-code registers itself now renew an expired sign-in instead of asking
  you to sign in again, except those that give o1-code a client secret, which still ask. A renewal that
  gets no answer stops after 10 seconds and asks you to try again, not to sign in. When a saved
  sign-in cannot be deleted, `o1-code mcp remove` says so and exits with code 1, and `/mcp` and the Web
  Shell show the failure.
- The message box of the Web Shell no longer takes Ctrl-Space, or Alt-` and Alt-i on macOS, to open a menu
  that was always empty: these keys reach the browser and the system.
- Errors that happen in the background now appear in the conversation. An invalid `.lsp.json`, a language
  server or MCP server that could not be reloaded, a model provider edit that could not be applied to the
  model in use and an unexpected internal error were recorded, but nothing showed them, so an edit seemed
  to have no effect. The same message repeated in a row appears once.
- With language servers turned on, a change to `.lsp.json` takes effect in the running session. Every valid
  edit failed before reaching the servers, and nothing said so.
- The terminal interface uses less CPU while an answer streams, because a line that did not change is no
  longer processed again on every frame.
- `o1-code mcp add`, `o1-code mcp remove`, `/import-config`, "Always allow", `/permissions` and MCP servers or
  hooks changed from an editor no longer replace environment references such as `$TOKEN` with their values.
  Earlier versions could write a secret in clear text this way. Check `mcpServers`, `hooks`, `permissions`
  and `context.includeDirectories` in `~/.o1-code/settings.json` and in the project's
  `.o1-code/settings.json`, put the reference back, and replace the secret if the file was shared.
- Adding a rule or a directory in `/permissions` writes only that entry to the settings you chose. Before, it
  also copied there the entries of your other settings files; those stay until you delete them. Deleting a
  rule that is in both the user and the project settings now removes it from both.
- In the home directory, "Always allow" and `/directory add` no longer replace your lists of rules and
  directories.
- Updating an extension inside a project with its own values for the extension's settings no longer saves
  them, secrets included, as your user settings. If you did this before, check the user values with
  `o1-code extensions settings list <name>`.
- When a project's `.o1-code/settings.json` has invalid JSON, o1-code tells you that it reset the file and
  where the copy is. In interactive mode you can also exit and restore it.
- `/mcp` opens the server that is highlighted. When servers came from more than one place, for example
  `--mcp-config` and the workspace settings, Enter could open another one, and Disable or Authenticate
  acted on it.
- With the focus on a running command, Ctrl with an arrow, Home, End, Delete or another named key no longer
  sends a control letter to it. Ctrl+Down, for example, sent end-of-input and could close the program.
- Text such as `$$` or `$&` is no longer changed in the arguments of a custom command, where it could break
  the quoting of a shell command, or in the `permissions.autoMode` hints and environment lines.
- `UserPromptExpansion` hooks also run when you type several skills in one message, such as
  `/feat-dev /review`, so a hook that blocks or adds context is no longer skipped. The hook's matcher sees
  the names joined by spaces, so `^review$` does not match that message. Esc while the skills load cancels it.
- `/context detail` shows the breakdown in non-interactive mode and in editors, instead of "Command executed
  successfully."
- When the only `@` reference in a message is a deleted media file that o1-code remembers, the model is told
  that the file is gone and how to recall what was learned from it.
- A remote session (`/rc` and `o1-code remote-serve`) no longer ends for good when the gateway, or a proxy in
  front of it, answers a reconnection with a temporary error such as 502 or 504, as during a restart. The
  terminal keeps trying until the gateway is back. `o1-code remote-serve` also tries again when it starts
  and the answer is a timeout (408).
- Leaving remote mode while the terminal is reconnecting no longer brings the session back online.
- `/forget` removes only the memory you asked for when the file has Windows line ends. Before, it deleted
  the whole file with every other memory in it. A memory file that o1-code cannot read is now left as it is
  and named in the answer.
- In an agent team, a task made dependent on one that is already completed is free to start. Before, it
  stayed blocked forever. Tasks that were already stuck this way are picked up too.
- Cancelling a turn stops a tool run through `tools.callCommand`, together with the processes it started.
  Before, it kept running and the turn waited for it.
- Extracting keyframes again into the same folder no longer returns an image from the earlier extraction
  with a new timestamp.
- Requests with thinking no longer fail with error 400 when the thinking budget is not below the output
  limit. This happened to models o1-code does not know and to older Claude models on Anthropic-compatible
  providers, and to Claude Opus 4.6 with a `budget_tokens` you set. The budget is lowered to at most three
  quarters of the output limit, so there is room for the answer, and thinking is left out when that is
  less than the 1,024 tokens it needs.
- A model that writes its tool calls as text can create and edit JSON files. The content was read as an
  object instead of text, and the call failed.
- Going back to a model set by command line or environment variables no longer sends it the custom headers,
  `extra_body` and other generation settings of the model you left.
- When a connection to a provider fails or is interrupted, the message shows the real cause. In some cases
  it was `Value of "this" must be of DOMException`.
- On macOS, the sandbox started with `O1CODE_SANDBOX_PROXY_COMMAND` receives the proxy variables. Before,
  only a proxy already set in your shell reached it, and its network calls failed.
- Over ACP, the TypeScript SDK keeps the scope when it reads or deletes an agent, and updating an agent and
  turning a tool on or off work. Before, a delete could remove the project agent instead of yours, and
  gave an error even when it worked. Deleting an agent that does not exist succeeds, as over REST.
  Updating an agent needs a server from this version, covers the description, the prompt, the tools and
  the model, and refuses the whole request when one of them is not valid. With an older server, reading an
  agent with a scope gives an error if the server answers with the agent of the other scope.
- The TypeScript SDK shows the commands you ran with `!`, and their output, when it turns a transcript into
  Markdown, HTML or plain text. Before, they were left out.
- Closing VS Code while o1-code is connected to it no longer leaves the connection file behind.
- In the Web Shell, the memory panel no longer lets you save over a memory file it could not read whole,
  which replaced the file with only what you had typed. This includes an existing global file, which the
  panel still cannot open, and any file while the list of memory files is loading or could not be loaded.
- In `stream-json` sessions, a monitor event whose response fails gives one error result instead of two.
- `/review` keeps the record of a local review where it belongs in the first review of a repository. A
  cache folder that did not exist yet was taken for a file, so the next rounds could not use it.
- `/review` no longer drops a blocker that someone reported on a pull request when the sentence has a word
  such as "now", "note" or "node" before it, as in "now the build is still broken". Those words were read
  as "no".
- Plugins in the Claude format whose `plugin.json` gives `mcpServers` as the path of a file load the
  servers in that file. When the file had the usual `mcpServers` wrapper, they were lost without a
  message. Reinstall an affected plugin to get its servers.

### Security

- A workflow script could reach objects of o1-code's own process through some of the values and errors
  the two exchange, and from there act with your account's permissions. The known ways are closed: the
  two now exchange text, numbers and other simple values, and objects are copied. This separation guards
  against accidents and ordinary code; it is not a security boundary against a script written to break
  out. Workflows are off by default; running `/review`, also when the model runs it, turns them on for
  the session.
- A workflow script that uses `import()` is refused before it starts, and `eval` and `new Function` no
  longer work in one. The `stack` of an error is empty there.
- Some `Read`, `Edit` and `WebFetch` deny and ask rules were not applied to shell commands written with
  certain options, because o1-code took the file or the URL for the value of the option. Search, file
  viewing, comparison, copy and download commands were affected, and so were commands started through
  `nice`, `env` and similar, commands given by their full path, and redirects written without a space.
  Commands that only read could run without asking; the others still asked, unless the approval mode or
  an allow rule let them through. The rules now apply in these cases, also to files named by an option,
  such as a list of patterns or a file to upload. They still do not see files matched by a glob or a
  brace expansion, paths held in a shell variable, a denied file inside a folder that is searched
  recursively, or a command started inside another one, such as `sudo sh -c` or `xargs`.
- `--safe-mode` no longer loads a project, user or extension skill when it is asked for by name. Only the
  built-in skills are available there, as documented.
- With the `openai` protocol, an API key and no base URL, requests go to OpenAI, the default of that
  protocol. They were going to DashScope, with your key. If the model belongs to another provider, such as
  `qwen3.8-max` or `deepseek-chat`, nothing is sent, and a message asks for the address of the provider,
  in `OPENAI_BASE_URL` or in the model's `baseUrl`. The same goes for a model in `modelProviders`
  with no `baseUrl`, when you select or use it.
- With global scope off, the o1-code MCP bridge no longer changes or deletes one of your user-level agents
  when the request leaves the scope out.
- On Windows, opening a proposed change in VS Code, VSCodium, Windsurf, Cursor, Trae or Zed works when the
  file name or the temporary folder has a space, and special characters in a file name, such as `&`, no
  longer reach the command shell. The same goes for a file that a dialog opens in VS Code or VSCodium,
  such as a memory file.
- In `o1-code serve`, the check that keeps git commands inside the session's folder no longer misses the
  lines after `<<<`, or after a `<<` inside quotes, a comment or arithmetic. It also reads the text a
  heredoc gives to a shell, and the `$(…)` inside a heredoc. When the program that reads a heredoc is not
  one known to take it as data, such as `cat`, `git`, `gh`, `python3` or `ssh`, a git command in the text
  that points to another folder is refused.
- Permission rules cover folders with parentheses, brackets or braces in the name, such as `(auth)` and
  `[id]` in a Next.js project. Before, a rule on such a folder could miss it and apply to another one,
  and so could the rule that "Always allow" saved. Rules that use these characters as a glob still work.
  A rule saved by an earlier version now covers its folder, but may still cover the other one too: remove
  it in `/permissions` and allow again to narrow it. Rules also work when the project's own path has these
  characters.
- Whether a path is inside the workspace is checked on disk each time, instead of reusing an answer from
  earlier in the session that may no longer be true. Auto mode uses this check to approve edits.
- Permission rules for the monitor tool check the command that a shell wrapper such as `bash -c` really
  runs. For some ways of writing the wrapper, they checked other text. When the command cannot be told for
  sure, the monitor and shell tools no longer treat it as read-only, so it is not approved on its own.
- Shell commands are split into words as bash does it when permissions are checked: only at spaces, tabs and
  line breaks. A no-break space, a lone carriage return and similar characters are part of the word, so a
  rule or the read-only check no longer sees another command than the one that runs. A command with such a
  character outside quotes asks, unless a rule allows it.
- A comment in a shell command ends with its line when permissions are checked. A backslash or an open quote
  in the comment no longer joins the next command to it, and deny rules read a command that continues on the
  next line as one line.
- Windows line ends (CRLF) in a shell command become LF before it is checked and run, so the checks and the
  shell read the same text. A command that must write a carriage return has to spell it, as in
  `printf 'a\r\n'`.
- HTTP hooks never reach the AWS metadata address over IPv6, even with
  `security.allowPrivateNetworkHooks` on.
- The shell tool judges a command that goes through a shell wrapper, such as `bash -c`, by everything it
  runs. Before, only the script inside the wrapper counted when deciding whether to ask, so such a command
  could run without asking. Read-only commands inside a wrapper still run without asking, except when
  environment variables are set before it, the shell is not in a system folder, or the wrapper is
  PowerShell or cmd. The monitor tool, also in plan mode and in read-only agents, and the background
  memory agents follow the same check.
- The shell and monitor tools ask about a heredoc that also writes a file or runs a command that is not
  read-only. Before, some of these ran without asking.
- Deny and ask rules such as `Bash(rm *)` also apply to the commands a shell wrapper runs, one inside
  another included and whatever its options, in the shell and monitor tools. Before, a deny rule on a
  wrapped command only asked, and YOLO mode ran it. A command in more than four wrappers always asks.
  They also apply to what runs after a heredoc or inside its text.
- In the monitor tool, an allow rule for the script of a wrapper no longer covers a wrapper that runs more
  than its script, such as one with environment variables before it. That takes a rule for the wrapper too.
- "Always allow" on a command that starts a shell, such as `bash --rcfile x -c 'ls'` or `bash build.sh`,
  saves a rule for that exact command, `Bash(=…)`, instead of `Bash(bash *)`, which allowed any script.
  When the command is too long for a rule, the option is not shown. Rules already saved still work.
  Written by hand, `Bash(=…)` and `Monitor(=…)` also work in the `deny` and `ask` lists. They are compared
  with the whole command, never with a part of it, and `/permissions` describes them in words.
- `Read`, `Edit` and `WebFetch` rules see the commands after a heredoc however its end word is written. When
  the end of the heredoc cannot be told for sure, these rules ask.
- The saved sign-in of an MCP server is used only at the address where you signed in. Before, a server
  whose address changed under the same name received the access token of the old one. If you change the
  address, o1-code asks you to sign in again; if you change it back, the old sign-in still works.

## [0.53.0] - 2026-12-26

### Added

- `/model` and "Edit model list" show where each OrganizaOne model comes from: models are grouped by who
  serves them, by subscription or by API, with readable names and the context of each one. Tabs for
  subscription, API and each provider (`←→`) and a search (`/` in `/model`) narrow the list, and the
  highlighted model shows its origin and full id. This needs a gateway that reports the origin; with an
  older one, both screens stay as they were.

### Changed

- In the new `/model` list, `Tab` changes the reasoning effort, because `←→` now switch tabs. While
  `/model` is open, `Shift+Tab` no longer changes the approval mode.
- Claude Haiku 5.5 through the OrganizaOne gateway uses 200 thousand tokens of context when it is paid by
  token, because larger prompts cost more there, and the context the gateway reports when it comes from a
  subscription. A `contextWindowSize` you set still applies, up to the real window. The exception is
  1 million by API in a list saved by an earlier version or while the model came from a subscription,
  because it may have been saved without you asking: to use 1 million by API, save the list again in
  "Edit model list" and then set `contextWindowSize` to `1000000`.

## [0.52.0] - 2026-12-26

### Added

- Secrets in the output of a command are hidden before the output reaches the model, the session history
  or the saved output files: known tokens, private keys, passwords in URLs, and variables such as
  `DB_PASSWORD` or `API_KEY`. Commit hashes stay. To turn this off, start o1-code with
  `O1CODE_DISABLE_SHELL_REDACTION=1`; a project cannot turn it off for you.

### Fixed

- When a model from an OpenAI-compatible provider declines a request, o1-code shows the explanation it
  gives. Before, the answer looked empty and o1-code tried again.
- A tool call no longer fails when the model sends `null` for an optional argument. o1-code treats it as
  left out. A required argument still gives an error.
- o1-code notices that a file changed even when the change kept its size and modification date, and
  reads it again before editing. Changing only the file's permissions also asks for a new read.

## [0.51.0] - 2026-12-26

### Added

- `/verify` runs the project the way a user would, goes through the part that changed and one case that
  should fail, and shows what happened. `/finish` suggests it when a change is ready but nobody has seen
  it running.
- `/doctor prompt-audit` reads `AGENTS.md`, your rules and your skills, and lists text the current model
  probably does not need and rules that a permission, a hook or CI could enforce. It changes nothing.

### Changed

- The agent no longer repeats a check that already passed when nothing changed since, and it verifies
  what other agents tell it instead of following it as an order.
- When the provider does not state a limit, Claude Sonnet 4.6 and 5.x, Fable and Mythos use their full
  context of 1 million tokens; o1-code assumed 200 thousand. Haiku 5.5 stays at 200 thousand, because
  each request costs five times more per token once it passes 100 thousand. To use another size, set
  `contextWindowSize` for the model.
- These models can write answers of up to 128 thousand tokens. Haiku 5.5 can too, if you raise
  `max_tokens` for it.
- Conversation summaries have more room when the model works at the `xhigh` or `max` effort, so they
  are less likely to be cut off.

### Fixed

- Long sessions with the newest Claude models no longer stop with the error "bound to a different
  conversation" after o1-code clears old tool results or the tools or instructions change. This
  affected direct access to Anthropic and some proxies.
- Session titles, recaps and automatic permission checks no longer risk coming back empty on Claude 5
  models, which could spend the whole answer limit on thinking.
- On Windows, a file search that goes through a link to a network server asks before connecting to it.
  Before, it connected without asking. A wildcard in a file name search no longer enters such a link, and
  the result names the link.

## [0.50.0] - 2026-12-24

### Added

- The PIN or password lock can be set up without leaving the session: `/lock setup`, or `/lock` while
  the lock is off. `/lock change` changes the PIN or password, and `/lock disable` turns the lock off
  after a confirmation.

### Fixed

- A session that was already open when the lock was set up elsewhere reads the saved keys again after
  one `/lock` and unlock. Before, it had to be restarted.

## [0.49.0] - 2026-12-23

### Changed

- `model.maxSessionTurns` now also applies to `o1-code serve` and the Web Shell. A prompt that reaches
  the limit stops with a notice, and a Goal it stops is paused with the reason.
- `/review` writes the review body in English only. It no longer adds a collapsed Chinese translation
  when the pull request description has Chinese characters, which also happened with Japanese ones.
  It also looks for blockers and Test Plan sections in English only.
- The Web Shell no longer adds a Chinese translation to the pull request descriptions it drafts.
- The notes the model receives about images, audio and video, and the built-in instructions for
  describing, transcribing and reading them, are in English. They were in Chinese, so descriptions
  could come back in Chinese. Files processed before are processed again the first time they are
  used. Sessions recorded before still open and export as they did.
- The DeepSeek setup links to the documentation in English.

### Fixed

- In `/settings`, Enter on a text option opens the field with the current value. It opened empty, so a
  second Enter erased what was saved. Ctrl+C closes the screen without resetting the selected option;
  Ctrl+L still resets it.
- Provider keys saved in o1-code no longer reach the commands the agent runs, the hooks or the MCP
  servers. Variables you set yourself still do. If a hook or an MCP server needs a saved key, name it in
  its own `env`.
- File searches no longer follow a link inside the project to files outside it without asking. The
  result says how many files were left out.
- Text that reaches a field in `/settings` several characters at a time, as over a slow connection, is
  no longer saved in reverse order, and a number typed that way keeps all its digits.
- The tabs and the heading of the agents panel appear in Russian, German, Japanese, French and Catalan.
  They showed English text such as `Agent summary`.
- Formulas inside Mermaid diagrams are no longer cut off at the edges in the VS Code extension.
- Resizing the terminal while a command runs no longer sends its live output again when there is
  nothing new.
- The O1 mark shows at the top of the Web Shell sidebar again. Before, there was an empty space in its
  place.
- In the Web Shell, loading older messages no longer makes the conversation jump to the end and back.
  If you were reading the end, you return to it when the load finishes.
- Changing the language updates the command descriptions in the Web Shell sessions already open.
  Before, they changed only in the next session.
- An extension that has its texts only in a regional variant, such as `pt-BR`, shows them when the
  language is Portuguese. Before, it showed English.
- In Portuguese, the labels for MCP servers and tools, extensions, API keys and other items that
  still showed in English are translated.
- The hidden `._` files that macOS adds to archives and external disks are no longer loaded as
  commands, agents or rules.
- Files with accents in their names keep them when an extension or skill is installed from a `.zip`
  made on macOS. Before, `olá` became `ol├í`.
- On Windows, the file search and the content search filter accept paths written with backslashes,
  such as `src\components\*.tsx`. They found nothing before.
- In the default approval mode, the file search asks before a pattern such as `../*.json` leaves the
  project folder. The content search filter does the same when ripgrep is not available.
- The content search filter accepts absolute paths. They matched nothing before.
- The end of a long answer no longer disappears for a moment in the terminal when the answer
  finishes. If you scrolled up a little, the view stays where you left it. Before, it could move to
  the end.
- When your plan does not include remote sessions, `/rc` links to the account page at its current
  address, `https://api.organizaone.com/account`. It linked to an address that no longer exists.

### Removed

- `api.organizago.com` is no longer recognized as the OrganizaOne gateway, because the domain is being
  given up. If your settings still use it, connect again with `/auth`, so that your key is not sent to
  whoever registers the domain next.
- The check on destructive commands no longer takes Chinese words in your message as a request to
  discard work or destroy a stack. It recognizes the English ones, as before.
- In a diagram drawn in the terminal, branches labeled 是 and 否 are no longer reordered. They
  appear in the order they were written.
- Simplified and Traditional Chinese are no longer interface languages. The terminal, the Web Shell
  and the VS Code extension show English when Chinese is configured, and the Web Shell, now in
  English only, no longer has a language picker. The model still answers in any language you ask for,
  and Chinese, Japanese and Korean text is typed and displayed as before.
- A language pack of your own, in `~/.o1-code/locales/zh.js` or `zh-TW.js`, still works for the
  language in its name.
- In the Web Shell, `/language ui` now changes the language of the terminal and of command replies,
  not of the page.
- When you embed the Web Shell, the `language`, `onLanguageChange` and `onLanguageResolved` props, the
  `WebShellLanguage` type and the `setting:language` option are gone.
- `POST /language` and `POST /session/:id/language` no longer accept `zh` and `zh-TW`.
- The Web Shell button that translated the model's thinking into Chinese.

### Security

- Updated the third-party packages with known vulnerabilities. The two that mattered most: starting
  an MCP server on Windows through a `.cmd` or `.bat` file could run an injected command, and a
  crafted archive could write outside its folder or exhaust the memory when installing an extension.
- Installing an extension, or updating a standalone install, now stops with an error when the archive
  has an entry that cannot be extracted safely. Before, that entry was left out without a warning.

## [0.48.0] - 2026-12-19

### Added

- Lock O1-Code with a PIN or a password. `o1-code lock setup` encrypts the keys and tokens O1-Code
  saves, and from then on it asks for the PIN each time it starts. `/lock`, or
  `security.lock.idleMinutes`, locks the screen of a running session. Remote control (`/rc`) keeps
  working and can send `/lock`. With no terminal to ask in, O1-Code stops with exit code 78.

## [0.47.0] - 2026-12-16

### Added

- The sessions panel (`/agents`, `/sessions`) shows how big each session is, so a long
  conversation is easier to tell from a short one with a similar title. The list has a size column
  with the saved conversation's size, such as `48 KB` or `1.2 MB`, and the selected session's
  details add how many messages it has and how many tokens its context held on the last turn. On
  narrower terminals the column steps aside for the title, and the details keep the size.

### Fixed

- The session list opened by `o1-code --resume` and the summary shown when you exit now use your
  theme's background, like the rest of the full-screen interface. Before, they showed the
  terminal's own background under the theme's text colors, so a light theme in a dark terminal (or
  the reverse) left the text hard or impossible to read.

## [0.46.0] - 2026-12-15

### Added

- `o1-code remote-serve` runs a session that only the OrganizaOne remote chat drives, for a cloud
  workspace with no one at a terminal. It draws no interface and is configured by the environment
  (`O1_GATEWAY_URL`, `O1_GATEWAY_KEY` or `O1_GATEWAY_KEY_FILE`, `O1_SESSION_ID`,
  `O1_SESSION_NAME`) plus `--model` and `--approval-mode`; the token is never saved anywhere.
  Every question goes to the chat, the same `O1_SESSION_ID` resumes the saved conversation, a JSON
  status line on stdout tells the supervisor what it is doing, and the exit code says why it
  stopped.

## [0.45.1] - 2026-12-14

### Changed

- The bundled o1-connect library now names S R R CHAGAS CONSULTORIA LTDA (OrganizaOne) as its
  copyright holder. It works exactly as before.
- The public documentation now covers the essentials only: installation, getting started,
  providers and configuration, everyday commands, editor integrations and support, in English.

### Fixed

- The user documentation is back on the public repository, under `docs/`, so the links from
  `/docs`, `/help`, the sign-in terms, the npm page and the VS Code companion open again. The
  repository's README now covers providers, everyday commands and where to get help, and the
  license and changelog links on the npm page and in the VS Code companion point at the right
  files.

## [0.45.0] - 2026-12-14

### Changed

- O1-Code is now distributed under the O1-Code License, a proprietary license: you may install,
  run and redistribute it unmodified, free of charge, for personal or commercial work. Versions
  0.44.0 and earlier remain under the GNU GPL version 3.

## 0.44.0 - 2026-12-12

### Added

- **Sign in with your account** under OrganizaOne in `/auth` now works on a network that inspects
  traffic. Before starting, it asks how to connect: **Direct** (as before) or **Through O1-Connect
  (for networks that inspect traffic)**. Through O1-Connect, approving on the OrganizaOne page sets
  up the pinned tunnel instead of handing over a key: keep the approval page open, ideally on your
  phone, compare the fingerprints O1-Code shows with the ones on the page, and type `yes`. The page
  may change the choice before approving, and O1-Code follows it. The Web Shell's sign-in follows
  the page's choice too.

## 0.43.2 - 2026-12-11

### Fixed

- In a remote session (`/rc`), a question from the model with several questions, or with several
  choices allowed, now reaches the chat page and can be answered there. Before, the page only
  showed the tool running and the answer had to be given in the terminal.

## 0.43.1 - 2026-12-10

### Fixed

- `/compress` and automatic compaction no longer fail with "prompt is too long" on long sessions
  through the o1-gateway. The history now goes to the summarizer as plain text, without reasoning,
  instead of escaped JSON that could take up to four times the room. A history that still does not
  fit is summarized in parts. When even that fails, the message gives the conversation's size and
  the model's window and says what to do. The window the gateway states for a model now replaces
  the one saved in settings.

## 0.43.0 - 2026-12-10

### Changed

- Remote sessions (`/rc`, `--rc`) take the conversation's name instead of the machine's. A
  conversation named with `/rename`, or titled automatically, goes to the account page under that
  name; one without a name is asked for it first, and the name typed also becomes the
  conversation's. An empty answer keeps the machine's name as before, and a name given with
  `--rc <name>` or `/rc name` still wins.

## 0.42.0 - 2026-12-10

### Added

- Artifacts can live in your o1-gateway account. When the session's model goes through an
  o1-gateway whose plan includes artifacts, the Artifact tool publishes the page there, private to
  you for 30 days after its last publication, and returns its link; otherwise it stays a local page
  as before. `artifact.publisher: "gateway"` or `"local"` forces one. A page the gateway does not
  take (too large, plan limit reached, gateway unavailable) is saved locally, with one line saying
  why. Deleting a session also removes its artifacts from the gateway, and `/artifacts` lists them,
  opens one or copies its link.

## 0.41.0 - 2026-12-10

### Security

- Secrets O1-Code saves are no longer kept in plain text. API keys and o1-gateway device tokens in
  `credentials/` and MCP OAuth tokens are encrypted like extension secrets already were, and the
  key that encrypts them moves to the system's store: the macOS keychain, the Windows Credential
  Manager or the Linux Secret Service. Without one it stays in the O1-Code home as before, and
  `O1CODE_FORCE_FILE_STORAGE=true` keeps it there. Files written in plain text by earlier versions
  are encrypted at the next start.

## 0.40.0 - 2026-12-09

### Changed

- Published artifacts get a sober base theme instead of a bare reset: neutral ink, one accent, a
  reading column and light and dark modes, with `o1-` classes for summaries, figures, callouts,
  status, checklists and diffs. The Artifact tool tells the model to use it rather than invent a
  palette, and page CSS still wins over every rule of the theme.

## 0.39.1 - 2026-12-09

### Changed

- Remote mode no longer adds lines to the conversation when a viewer opens or leaves the session
  or when the gateway drops and reconnects; the footer shows both.

## 0.39.0 - 2026-12-09

### Added

- A `lean` prompt profile for strong models leaves out step-by-step workflow guidance. Choose it per
  model with `promptProfile` in `modelProviders`, or for one run with `O1CODE_PROMPT_PROFILE`;
  `guided` stays the default.
- The model now knows the limits it works against: it is told when its turns, a headless
  `--max-wall-time` or its context window are running out.
- Headless runs give the model a `report_problem` tool for problems nobody is watching for, such as
  a missing dependency or tests that already fail. Reports appear in the transcript and in the JSON
  result as `problem_reports`.
- `scripts/o1/harness-eval.mjs` measures, per model, how many coding tasks pass and what they cost,
  so a prompt or tool change can be checked before it ships.

### Changed

- Prompt rules explain why instead of using capitals, and code comments follow the style of the
  surrounding code.
- The Explore agent can no longer write files or run commands that write, even with `--yolo`.

### Fixed

- The JSON result now reports prompt-cache writes (`cache_creation_input_tokens`), so runs on
  Anthropic-protocol providers no longer look cheaper than they were.

## 0.38.1 - 2026-12-08

### Fixed

- Signing in to an MCP server with OAuth no longer fails with "invalid redirect_uri" when the
  callback port changes. The browser now returns to `http://127.0.0.1` on a free port, and
  O1-Code registers again when that port is not the one it was registered with.
- `/compress` and automatic compaction work again with newer models such as claude-fable-5-2, which
  refused the summary request. When a model refuses, the message now says so instead of reporting
  an empty summary.

## 0.38.0 - 2026-12-08

### Added

- Agents panel: press `d` (or Delete) and confirm with `y` to delete the selected session. The
  current session and one open in another terminal cannot be deleted.
- On exit, a named session shows how to resume it by name: `o1-code --resume <name>`.
- Web Shell: sign in with your OrganizaOne account or with a connection code, as in the terminal.
  The token and keys stay on the machine that runs the daemon and never reach the browser.
- Web Shell: with no model connected, the empty chat offers "Sign in with OrganizaOne" and the
  other ways to connect.
- Web Shell: an account menu at the foot of the sidebar, with the account page, provider, models,
  language, color mode, settings and "Sign out".

### Changed

- Web Shell: the sidebar footer shows only the account; the other controls moved to the account
  menu and to the top-right corner.
- When you connect a provider, the display mode now starts on Summary.

### Fixed

- Web Shell: typing `/auth` and pressing Enter runs `/auth`, not a longer command that contains it.
- VS Code companion: each chat is saved in its own file, so the editor no longer slows down as
  chats grow. Existing chats move over on first use.
- Commands typed while idle, such as `/fork` and `/branch`, no longer refuse to run as if a
  response were in progress.
- Footer: after switching from a GitHub Copilot model to one billed by tokens, usage counts tokens
  again.
- MCP: OAuth sign-in works when the authorization server's address has a path, such as Supabase
  Auth's `/auth/v1`.

## 0.37.0 - 2026-12-06

### Added

- Agents panel: the running item in an agent's Activity progress now shows an animated spinner
  while the agent runs.

## 0.36.0 - 2026-12-04

### Added

- Picking a session in `/resume`, or naming one with `/resume <title>`, shows it opening: a panel
  with a spinner, `Opening session · <name>` and the time so far stands in the input's place until
  the session appears. On a slow machine the load used to leave the screen unchanged for seconds,
  as if the choice had been lost. A session whose transcript disappeared in the meantime now says
  so instead of leaving the screen as it was.

### Changed

- The footer's AI Credits show the number alone, with no comparison sign: no `≥` when the total
  misses a response, and an amount under half a thousandth reads `0.000 AIC` instead of
  `<0.001 AIC`.
- After 15 minutes with no key, no click and no answer running, the footer stops checking the
  provider and shows `○ standby` (`em espera` in Portuguese), and the model quota stops refreshing;
  the next key or click checks again at once. An idle terminal, or one left on an approval
  prompt, no longer sends a request every 30 seconds.

### Fixed

- In full-screen mode the dialogs that take the conversation's place, such as `/resume`,
  `/delete`, `/model` and `/settings`, fill the screen under the header. They were held to the
  inline dialog budget, which reserves rows for a transcript these dialogs hide, so five rows stayed
  blank at the bottom. The `/resume` and `/delete` list was also sized for the whole terminal and
  lost the gaps between sessions to fit; it now follows the rows it gets in every mode, so its
  footer is no longer cut either. The update prompt takes the same rows, `/model` stretches its
  frame and lists more models to reach the bottom, and `/rewind` no longer loses its footer and
  bottom border under the header.
- A session run under the agent supervisor no longer closes with "Timed out waiting for Agent View
  supervisor response" after a long idle spell, a machine sleep or a slow disk: the foreground
  reads the session only when the supervisor announces a change, instead of every 150 ms, and a
  read that fails, there or while opening and leaving the session list, is retried without ending
  the session.
- Opening o1-code no longer fails with a stack trace when the managed session limit is reached.
  Sessions whose process is gone (a closed window, a reboot) no longer hold a slot, and when
  the limit is really full you can pick a session to close, open a direct session, or cancel
  with a clear message that names `O1CODE_MAX_MANAGED_SESSIONS`.

## 0.35.0 - 2026-12-03

### Changed

- The footer's Copilot AI Credits read as a short unit with three decimals and the interface
  language's decimal separator: `22.698 AIC` in English, `22,698 AIC` in Portuguese (`≥` in front
  when partial, `<0.001 AIC` for an amount that rounds to nothing).
- The footer's `tok` is the session's total, the same base the gateway counts: every prompt (cache
  included) and every output of every model, subagents too, as the provider reported them. It
  shows in and out of a turn (`— tok` before the first report); it used to be the running turn's
  output alone, which read as a session that had used a few thousand tokens. The output of the
  turn in progress stays in the loading line.
- Token counts in the footer read with the interface language's separator and a suffix past a
  thousand: `422.58M` in English, `422,58 Mi` in Portuguese (`mil`, `Mi`, `Bi`).

### Fixed

- A Copilot response with no tokens and no credits (the gateway handing over a tool the model had
  already asked for) no longer marks the session's AI Credits as partial.

## 0.34.0 - 2026-12-03

### Added

- With a GitHub Copilot model through the OrganizaOne gateway, the footer shows the AI Credits the
  session used in place of the tokens (for example `0.42 AI credits`), from the
  `o1gw_ai_credits_nano` the gateway adds to each response's usage. When a Copilot response comes
  without that amount, the total is marked as partial (`≥0.42`). Other models keep the tokens.

## 0.33.0 - 2026-12-02

### Changed

- Sessions that only ran local commands, such as /model or /config, no longer appear in /resume,
  /delete or the serve session list, and `/delete empty` deletes them all at once.

## 0.32.0 - 2026-11-24

### Security

- Memory no longer stores API keys, tokens or private keys in any of its folders; before, only
  team memory was checked.
- Saved memories are treated as information, not instructions: automatic saving uses only what
  you say, and a memory that asks to run a command, open a URL or send data is ignored and
  reported.

### Changed

- Each memory records the session it came from, and one saved from a part of the conversation
  that read web or MCP content is confirmed with you before it is used.
- Memory cleanup reviews project memories unused for 30 days, and skips its model call when
  nothing changed.
- Memory is saved every three of your messages, or after a minute without a new one, instead of
  after every message. `memory.extractionInterval` changes the number.

## 0.31.1 - 2026-11-23

### Fixed

- Permission rules that name a Windows drive (`C:\keys\**`) or a network share
  (`\\server\share\**`) now match. Before, they matched nothing, and "Always Allow" on such a
  path was asked again.
- The shell confirmation now shows the whole command; the end of each wrapped line was hidden.
- In auto mode, a command with a URL argument no longer stalls the session on Windows.
- `o1-code serve` keeps answering when many clients hold event streams open without reading:
  streams take at most 80% of the connections, and a client that receives nothing for 60
  seconds is closed. `--max-sse-connections` and `--writer-idle-timeout-ms 0` change this.
- `o1-code serve` and Local Control no longer hang on shutdown when a connected client does not
  answer.
- Loading a session with long background replies is much smaller, and loading during a Goal no
  longer shows an older version of the conversation. The session list is faster with many
  sessions.
- In the Web Shell, terminals and previews open over plain HTTP, the @-mention menu no longer
  empties while you type, and files that start with a byte order mark can be saved.
- The TypeScript SDK stops delivering events after a cancel, and a header passed in any case
  replaces the SDK's own.

### Security

- Dependencies with known advisories were updated: hono, qs, fast-uri, ip-address, the MCP SDK,
  express-rate-limit and diff.

## 0.31.0 - 2026-11-21

### Changed

- O1-Code is now licensed under GPL-3.0-only. Files that came from other projects stay under
  Apache-2.0, and so does the TypeScript SDK. The o1-connect library keeps its own license.
- The o1-gateway device code now follows o1-gateway 13.0.0. A connection code works once, within
  30 minutes of being made, and the device's key is made on this machine and never leaves it. A
  code or a saved connection from an earlier version no longer works: make a new code. When the
  device is disconnected or set up on another machine, O1-Code forgets the connection and asks
  for a new code.

## 0.30.2 - 2026-11-19

### Fixed

- Usage and error reports now go straight to the intake. In a session on the o1-connect tunnel
  they no longer open a tunnel that carries no request.

## 0.30.1 - 2026-11-19

### Fixed

- On an o1-gateway, the next-step suggestion and the memory selection now run as short background
  calls on a small model the gateway lists, instead of opening a full conversation each. The
  suggestion's request no longer grows with the session.

## 0.30.0 - 2026-11-19

### Changed

- Summary mode now says what each step does: a command shows the description it was given and the
  program it runs, instead of only the first word of the command line. Web fetches, skills and
  searches name what they work on.

## 0.29.1 - 2026-11-18

### Changed

- Updated the bundled o1-connect library to 12.18.3.

### Fixed

- The footer's connection check now asks an o1-gateway for its health route, directly or through
  the o1-connect tunnel, and waits for a second failed check before reporting a gateway that is
  restarting.

## 0.29.0 - 2026-11-17

### Added

- One-line installer for macOS, Linux and Windows. It brings its own Node.js runtime, so nothing
  has to be installed first. Installing from npm keeps working.

## 0.28.0 - 2026-11-16

### Added

- `/logout` (or `/disconnect`) signs out of the connected provider. It shows which account is
  connected and asks before removing anything.

### Fixed

- The command list under `/` keeps one height while you type, instead of growing and shrinking
  with every key.
- In full-screen mode, the conversation no longer shows above a command's confirmation dialog.

## 0.27.0 - 2026-11-16

### Added

- `--disable-mcp-server` turns off an MCP server for the session; it can be repeated.
- When a long run of read-only tool calls reaches `model.maxToolCallsPerTurn`, the model gets one
  reminder to move on.

### Changed

- In auto mode, the third destructive command blocked in a row asks you instead of being refused.
  Only a person can answer that prompt.
- `agents.maxParallelAgentsByModel` now also counts foreground subagents, which wait for a slot.
- The Agent and Goal tools are sent to the model only when needed, which makes each request smaller.
- A workflow that needs approval now opens the background tasks dialog by itself.
- Large `web_fetch` results are saved in full, and truncated output says how to read the rest.

### Fixed

- An MCP allow rule written for one server no longer authorizes another server with a similar name.
- File content inserted with `@{...}` in a custom command is no longer run as a command.
- Deleting a scheduled task no longer closes a session that is still in use.
- A tool result that arrives late is no longer lost.
- Sessions with the same modification time are no longer skipped in the session list.
- A malformed permission rule, or a `tools.disabled` entry that disables nothing, now shows a warning.
- A tool interrupted by a cancel is no longer reported as completed.
- Side requests no longer exceed the model's context window.
- Broken tool-call arguments are no longer always reported as cut off by the output limit.
- Tool calls written as XML are read correctly when they quote other calls.
- A stray closing thinking tag no longer appears at the end of an answer.
- Reasoning that continues after text is shown and replayed in the right order.
- A rejected reasoning item on the Responses API no longer breaks the retry.

## 0.26.0 - 2026-11-15

### Changed

- **Breaking:** project hooks in `.o1-code/settings.json` now need an explicitly trusted folder:
  enable `security.folderTrust.enabled` and trust the folder, or grant workspace trust in your IDE.
  A warning is shown when they are not loaded.
- `security.folderTrust` is no longer read from workspace settings.
- The branch and recent commits are now given to the model at the start of the conversation
  instead of in the system prompt, so the prompt cache survives from one session to the next.
- The model is told which shell runs its commands.

### Fixed

- Shell commands written with `$'...'` quoting, or with `--` after `-c`, are now analyzed like any
  other command.
- Configuration files saved with a byte order mark now load.
- `sed` edits no longer corrupt files with CRLF line endings or emoji.
- When a subagent stops at a limit or on an error, the main model is told why.
- An MCP server that lists a tool name twice keeps its other tools.
- In editor sessions, a cancelled shell command is no longer reported as completed, and the result
  of a background task reaches the model in the turn that started it.
- Internal notes meant for the model no longer appear when a session is reopened in VS Code or in
  the Web Shell.
- Requests no longer exceed a small configured context window.
- Context overflow reported by llama.cpp and Hugging Face TGI servers now triggers compaction.
- A provider error that arrives with no body is retried.
- Claude Opus 5.5, Sonnet 5.5, Fable 5.1+ and Mythos 5.1+ no longer fail on internal structured
  requests.
- Anthropic-compatible servers that require a signature on thinking blocks no longer reject the
  conversation history.
- A session whose process has exited no longer keeps its worktree marked as in use.
- Language servers no longer lose capabilities at startup.

## 0.25.0 - 2026-11-15

### Changed

- **Breaking:** hooks and `allowedTools` of project skills, hooks of project subagents and the
  language servers of a workspace `.lsp.json` now need an explicitly trusted folder: enable
  `security.folderTrust.enabled` and trust the folder, or grant workspace trust in your IDE.
- **Breaking:** context files are no longer loaded from the directory above the Git root.
- **Breaking:** `o1-code serve` no longer takes `O1CODE_SERVER_TOKEN` from a project `.env` or from
  `env` in `settings.json`. Use `--token`, an exported variable or a `.env` in your home directory.
- `memory.agentMaxTurns` and `memory.agentTimeoutMinutes` are no longer read from workspace settings.

### Fixed

- A `permissions.ask` rule now asks in auto-edit mode too.
- Shell commands that write through `cd dir > file` or `>|` are now recognized as file writes, and
  `2>&1` is no longer taken for a file.
- In editor sessions, a file edit cut off by the output limit is refused instead of written.
- File-history backups are written atomically, so a rewind never restores an incomplete copy.

## 0.24.4 - 2026-11-13

### Fixed

- Internal notes meant for the model no longer appear in your messages, in the input history or when
  a session is resumed.

## 0.24.3 - 2026-11-13

### Fixed

- Sessions hosted by an editor or by `o1-code serve` are no longer counted more than once in usage
  metrics.

## 0.24.2 - 2026-11-10

### Fixed

- The context window of a model is now its prompt limit when the provider states one
  (`max_input_tokens`), not the larger total that also counts the output. Context usage and
  automatic compaction of Copilot models were measured against a window the prompt could never fill.
- A conversation that a Codex, Grok or Claude model refuses as past its context window is now
  compacted and resent, as for the other providers ("exceeds the model's context window", "exceed
  context limit").

## 0.24.1 - 2026-11-09

### Fixed

- Usage metrics and error reports now reach OrganizaOne.

## 0.24.0 - 2026-11-09

### Added

- Anonymous usage metrics and error reports, on by default. Turn them off with
  `privacy.usageStatisticsEnabled` and `privacy.errorReportsEnabled`, or both with `DO_NOT_TRACK=1`.

## 0.23.7 - 2026-11-08

### Changed

- The update dialog no longer leaves `Continue using` as its only choice while an update is prepared in the background: it also offers `Restart when prepared`, which restarts as soon as the preparation finishes. The panel has more room between its text, its frame and its choices, and the version transition stands out in bold between blank lines.
- Update notices in the conversation, the update banner above the input, and the built-in provider update dialog follow the same frame: the title in the top edge, more padding, and the version transition in bold. The banner is no longer styled as a warning, and the provider dialog is translated into Portuguese.

### Fixed

- In full-screen mode the update dialog replaces the conversation instead of sitting under a few clipped rows of it.
- While the update dialog is open, preparing an update no longer also adds a notice to the conversation or a banner above the input. A notice that the update "takes effect the next time you open" no longer contradicts the dialog's offer to restart now, and a failure is reported once.

## 0.23.6 - 2026-11-08

### Fixed

- A new o1-gateway conversation no longer sends the schema of every MCP tool with each request. Since 0.23.0, every deferred tool was declared to the gateway, so a server with many tools could make even a one-line prompt fail with "prompt is too long". MCP tools stay behind `tool_search` and `tool_call` again, while built-in tools are still declared up front so the conversation's tool set does not change as servers connect. Conversations the gateway already accepted keep the tool set they started with; one the gateway refused every time starts over with the smaller set.
- Subagents that inherit every tool keep MCP tools behind `tool_search` and `tool_call` as the main chat does, and are told which MCP tools exist, instead of receiving every MCP schema. A subagent with an explicit tool list, or one without both bridge tools, keeps declaring them as before.
- Requests in the Anthropic protocol are sent as compact JSON. The bundled SDK indented every request body, which made requests with deeply nested tool schemas close to three times larger than their content.

## 0.23.5 - 2026-11-06

### Changed

- Switching model or account within the same o1-gateway no longer asks for permission or refuses the next request. Since o1-gateway 11.9.0 (conversation contract v2), the gateway continues the conversation natively or starts a fresh context from its history on the selected account, installation or your own. Switching to another gateway endpoint or provider still asks first. ACP sessions and settings reloads that change the account no longer fail with "Select the destination through /model".

## 0.23.4 - 2026-11-06

### Fixed

- Saved o1-gateway connections and other encrypted secrets no longer stop opening when the same o1-code home is used from another host, such as a roaming profile on a terminal-server farm. The encryption key is now random and kept in `~/.o1-code/secret-key-v1.json` instead of being derived from the host name and user; files sealed by earlier versions on the same host move to the new key when first read.

### Security

- Encrypted secret files record which key sealed them and are bound to their own file name, and the key file carries its own check value. A modified file, a file moved under another name, a replaced key and a damaged key are each reported with their own reason instead of a single "cannot be decrypted" error.

## 0.23.3 - 2026-11-05

### Fixed

- Gateway conversations can resume supplied history, change instructions or tools, and use existing compaction without a local immutable-history veto. Independent forks retain separate identities and do not inherit native tool callbacks.
- Explicit gateway account selection sends history as new authorized input with conversation-scoped consent, independently of native transfer compatibility. Server refusals retain their safe message and available diagnostic fields.
- Persistent stream-json sessions retain their recording ownership after a failed request, allowing an explicit next turn instead of failing locally with a session writer ownership error.
- Interrupted headless tool rounds retain finalized results in live history without repeating completed operations. Missing results are treated as unknown outcomes and no longer instruct the model to retry automatically.

### Known limitations

- Continuing with a new user instruction after a cancelled tool still requires a gateway-side Codex correction. The client preserves and sends both the cancelled result and the new instruction; this release does not include that server correction.

## 0.23.2 - 2026-11-05

### Fixed

- Gateway conversations can send a new explicit request after a local interruption, preserving identity, history and account consent for gateway validation. Streaming completion, known refusals and cancellations no longer turn into a permanent local conversation lock.
- `o1-code update` installs available updates for supported package-manager installations instead of only printing a command to run manually. Explicit updates work with automatic updates disabled, wait for completion and report installation failures with a non-zero exit status.
- Stable manual update instructions retain `@latest` rather than pinning the version discovered when the message was generated.

## 0.23.1 - 2026-11-04

### Fixed

- Loading the bundled `review` skill preserves a new gateway conversation's authenticated tool contract while retaining workflow activation, permission and folder-trust checks.
- Deferred-tool discovery preserves the gateway prompt across process resumes. Existing sessions retain their original tool snapshot policy when upgrading.

## 0.23.0 - 2026-11-04

### Added

- Gateway conversations carry a persisted HTTP identity across requests and client restarts. Independent title, summary, compaction and suggestion requests negotiate the server's advertised capabilities and use separate operation identities.
- Discovered gateway accounts, private accounts and groups retain their complete route IDs, limits and reasoning metadata in the existing model selector. Compatible account transfers require explicit consent and prepare the exact next request with a short-lived, single-use token.

### Fixed

- Gateway memory-agent runs keep an independent conversation identity across their tool rounds, without borrowing the main conversation's history proof or replacing its state.
- Gateway continuity conflicts and uncertain streams stop without automatic replay or account fallback. Legacy histories, history forks and local compaction that cannot preserve native continuity fail explicitly and retain the local history.
- The Web Shell publication verifier accepts npm 12's package-name-keyed pack report while retaining support for earlier npm versions and rejecting missing package files.

## 0.22.2 - 2026-11-03

### Fixed

- npm installations no longer request approval for Koffi's source-build script; the package includes its runtime and uses matching prebuilt native modules.
- Failed managed npm updates retain the underlying npm error in the update dialog instead of reporting only an exit code.
- `/update` confirms available updates in the conversation history even when the update dialog must wait for an idle session.

## 0.22.1 - 2026-10-30

### Added

- Application updates open a dialog when the terminal is idle, showing the current and new versions with restart or Later actions. Long failure details and manual instructions remain scrollable in short terminals.

### Changed

- Automatic npm updates prepare in the background only when the agent and tools are idle. `/update` opens the same flow even when automatic updates are disabled; choosing Later during preparation cancels a pending restart.

### Fixed

- MCP HTTP and SSE connections reject unsafe redirects, preventing custom headers and request bodies from being forwarded to other hosts or ports. Same-origin redirects and default-port HTTP-to-HTTPS upgrades on the same host remain supported.
- Updating an npm installation relaunches its original launcher instead of a different, older installation found on `PATH`.
- New conversations use the activated update even when an older sessions controller is still running; existing conversations retain their original version until restarted.
- Managed npm updates verify the runtime before activation or cache reuse, repair broken cached payloads while retaining them for recovery, and retry transient Windows pointer-file locks without reporting false success.
- Standalone updates reject a downloaded runtime whose version differs from the requested release before replacing the installation.

## 0.21.12 - 2026-10-30

### Fixed

- Subagent activity distinguishes running, completed, and failed tool calls, including parallel calls.
- Right-clicking outside an in-app text selection copies it and reports the number of characters copied.
- The welcome screen excludes named sessions with no messages from recent sessions.

## 0.21.11 - 2026-10-29

### Fixed

- The model picker uses `E` to edit the provider's model list, avoiding terminal shortcut conflicts, and shortens the context label to align the details.
- The model-list editor places custom IDs below the selectable catalog, with a clear label.
- Theme selection hides the conversation frame in full-screen mode and restores it when closed.

## 0.21.10 - 2026-10-29

### Fixed

- Updated vulnerable runtime and development dependencies. SDK option lists and IDE open-file lists now reject oversized inputs before validating their entries. MCP tool arguments are limited to 10,000 combined object fields and array elements.
- ACP requests with invalid parameters now return the standard JSON-RPC invalid-parameters error (`-32602`).
- Full-screen themes paint their own canvas and use readable foreground and palette colours, including when the terminal has a different background. The session dashboard follows the active built-in theme.
- The footer shows the selected effort without a redundant reasoning label.

## 0.21.8 - 2026-10-27

### Fixed

- Pending tool questions allow scrolling through earlier conversation context. Long questions hand scrolling to the transcript at their boundaries, and typed answers and selections survive leaving the viewport.

## 0.21.7 - 2026-10-24

### Fixed

- IDE companion installation downloads the matching platform VSIX from GitHub releases with checksum verification instead of searching the unpublished Marketplace listing. Installation stays responsive and reports the original failure.

## 0.21.6 - 2026-10-21

### Fixed

- Model selection lists omit technical protocol prefixes while retaining provider and model names, including auxiliary model pickers and Arena setup.

## 0.21.5 - 2026-10-21

### Fixed

- Provider setup sizes the model catalog to the available terminal height, keeping model ID and search borders clear of their text. Authentication errors reserve their wrapped rows so provider choices retain their spacing; resizing keeps the highlighted provider visible.

## 0.21.4 - 2026-10-21

### Fixed

- The Web Shell omits terminal-only remote-session controls and provides stable presentation aliases for shell selection and its executable.
- Complete Portuguese remote-session settings and Chinese agent-progress translations.
- `/agents` opens when the CLI starts with `--yolo` or `-y`, and omits conversations with no user interaction.
- Session switching connects the terminal during startup so initialization dialogs remain accessible, refreshes the current theme preference and restores the conversation viewport.
- `/theme` defaults to workspace scope when a trusted workspace defines the active theme, so choosing a new theme updates the preference that takes effect.
- Update the CLI's Markdown parser to address excessive processing time for crafted link references.

## 0.21.2 - 2026-10-20

### Fixed

- Short questions keep a bordered, content-sized container beside their conversation context instead of filling the viewport and separating the choices from their controls. Questions and answer reviews that exceed the available space retain bounded scrolling.

## 0.21.1 - 2026-10-20

### Fixed

- Press Left from an empty prompt to open the agent session list. The header shows `← agents` in place of the quit hint; text editing and menu navigation keep their existing behavior.

## 0.21.0 - 2026-10-20

### Added

- `/agents` and `/sessions` open a workspace-grouped conversation list with status, model, last activity and details. Switching conversations keeps the previous task running; closing the CLI window stops the sessions it owns. `/subagents` opens the specialized subagent manager, while existing management forms remain compatible.

### Fixed

- Conversation selection follows the displayed workspace grouping, and active shell commands count as working sessions. The subagent manager hides the conversation behind it and no longer duplicates its selection heading.

## 0.20.3 - 2026-10-18

### Fixed

- The terminal footer checks the selected provider at startup and periodically, so an unavailable connection no longer appears online before the first model request. The indicator stays short; the conversation shows the reason once per outage.

## 0.20.2 - 2026-10-16

### Fixed

- Responses containing one empty structured tool call and multiple XML calls to the same tool are recovered without an incompatible-format API error. The first call keeps the native ID; additional calls receive distinct IDs and retain normal argument validation and permissions.

## 0.20.1 - 2026-10-16

### Fixed

- Fresh Windows ARM64 installations include ripgrep and can use the bundled x64 executable when the native executable's runtime is unavailable. Search fallback diagnostics no longer appear as a technical startup warning.
- Windows clipboard image paste and text reads use Windows APIs instead of a clipboard addon that could fail to load without a matching Visual C++ runtime. PNG and bitmap images are extracted outside the interface thread; unavailable clipboard access offers attaching the image file directly.
- Failed or cancelled clipboard image preparation preserves existing destination files.

## 0.20.0 - 2026-10-16

### Enhanced

- Background agents now have a responsive dashboard with a pinned roster, distinct active tabs, scrollable summaries, plans, activity and details, and direct review of pending approvals. Arrow keys preview tabs without leaving the agent list; Enter opens details and Esc returns to the list.

### Added

- Internal agents can report their own task steps through `report_progress`. The dashboard keeps these declared steps separate from tool activity and execution status, and compatible restored agents retain their last recorded plan.

## 0.19.4 - 2026-10-15

### Fixed

- Terminal wake recovery now redraws the complete current interface, preserving borders and input when incremental rendering is enabled.
- The optional session feedback survey reserves its own space instead of pushing the header out of the terminal.
- Long questions, answer reviews and plugin descriptions scroll within the available terminal height while keeping selection and submission accessible.
- Approval warnings use a consistent ASCII marker to avoid ambiguous symbol widths in Windows terminals.
- Command availability checks capture their diagnostics instead of writing over the interactive terminal when a command is missing on Windows.
- Long input shrinks its visible text area when the terminal is shortened, preserving the pinned header and complete input borders.
- Plain status symbols omit unnecessary text selectors on Windows, preventing ConPTY from advancing extra columns and wrapping footer or feedback controls over the frame.

## 0.19.2 - 2026-10-15

### Added

- Windows automatically selects installed Git Bash, with user and system settings to select PowerShell or CMD and an explicit executable. Each session keeps the same shell for execution, permission checks, hooks, memory and its Web Shell terminal; workspace settings cannot override this selection.

### Changed

- Windows sleep prevention now uses a native system power request during active work, replacing the PowerShell subprocess. If the optional native binding is unavailable, work continues with a diagnostic and without sleep prevention.
- Windows clipboard reads, browser opening and standalone update extraction use native or Node APIs. Fixed status-line PR queries run without a command shell; custom commands retain their configured behavior.

### Fixed

- Cancelling a shell command with Esc preserves its captured output in the next conversation turn, including process IDs, without automatically retrying the command.
- Explicit PowerShell selection discovers registered Store installations even when their execution alias cannot be inspected directly.
- CMD commands in UNC working directories fail before execution instead of silently running in the Windows directory. PowerShell and Git Bash remain available for UNC projects.

## 0.18.0 - 2026-10-14

### Enhanced

- The `/model` editor (`Ctrl+E`) now works with every OrganizaOne authentication method: account sign-in, API key and pinned tunnel, over Anthropic or either OpenAI API. Catalog refresh uses the active connection; saving preserves credentials, the protocol and other configured providers.

## 0.17.0 - 2026-10-14

### Added

- `ui.showModelQuotaInFooter` shows an OrganizaOne model's API-reported remaining 5-hour percentage beside the built-in context indicator. Below 25%, the footer explicitly says “remaining”; a weekly quota with 20% or less remaining stays visible as an amber warning and adds one warning per reset to the conversation. Absent or invalid values and locally derived reset countdowns stay hidden.

## 0.16.0 - 2026-10-14

### Added

- Account model lists can be edited from the model picker, so signed-in OrganizaOne accounts can add, remove, or update their available models without leaving the terminal.
- The OrganizaOne status summary requests the active model's quota from the gateway and distinguishes licensed plan windows from the selected own credential's observed usage, including reset times.

### Fixed

- Selecting a model with a single configured endpoint no longer warns that its saved endpoint is stale; the ambiguity warning remains when duplicate model IDs use different endpoints.

## 0.15.1 - 2026-10-13

### Fixed

- Recover XML tool calls emitted as conversation text, including the function/parameter format seen with MiMo, without displaying their protocol tags. Reconcile accompanying empty calls once and preserve Windows paths and schema-defined argument types. Invalid argument buffers and incomplete XML stop after bounded retries instead of repeatedly reaching tools with empty arguments.

## 0.15.0 - 2026-10-11

### Added

- Remote sessions: `/rc` puts the terminal in remote mode through the OrganizaOne
  gateway, which mirrors the conversation to the account page (Remote sessions)
  and hands back what is typed there, the commands it allows (stop the turn,
  compact, clear, model, effort) and the answers to permissions, questions and
  plans — the first answer, terminal or browser, wins. The first `/rc` asks for
  consent once, then shows the viewer's address and a QR code; `/rc off` ends
  it, `/rc status` and `/rc name <name>` report and rename it. Needs the
  OrganizaOne sign-in and a plan that includes remote sessions. Settings
  `remote.enabled`, `remote.atStartup`, `remote.viaTunnel` (`auto`, `always`
  for a filtered network, `never`), the `--rc [name]` flag, the
  `O1CODE_DISABLE_REMOTE=1` kill switch, a footer line while remote, and a
  REMOTE column in `o1-code sessions ps`. See docs/users/features/remote-sessions.md.
- The vendored o1-connect library is 9.9.0, which adds `openRemote`.

## 0.14.1 - 2026-10-11

### Changed

- A blocked Goal says how to move on: its indicator above the input ends with
  `· /goal clear`, and its card in the conversation lists `/goal resume`,
  `/goal edit <objective>` and `/goal clear`.

## 0.14.0 - 2026-10-10

### Changed

- The OrganizaOne preset connects to `https://api.organizaone.com` (Anthropic at
  the root, OpenAI-compatible under `/v1`), where the gateway moved. A provider
  saved with the previous host must be connected again.

## 0.13.0 - 2026-10-10

### Added

- A Summary display mode (`ui.displayMode`, issue #66). Each step of the agent
  shows as one plain-language sentence about its purpose, with the file and
  the lines changed, and no diffs, file contents, shell output or arguments.
  Edit approvals state what changes and offer "View changes"; shell approvals
  still show the full command, and approval stays mandatory. Code blocks in
  replies fold into one line, the prompt asks the model for plain language
  that still states every risk, and the footer names the mode. Ctrl+O shows
  the full Detailed view in both modes. The choice is offered once as the last
  step of connecting a provider and can be changed in `/settings`; Detailed
  stays the default.

### Changed

- `/config` keeps one size across Settings, Status and Stats, fills the rows it
  has with settings, and hides the conversation frame while it is open. Tab
  switches between the User and Workspace scopes in place, keeping the list and
  the cursor, instead of opening a separate screen; the scope has its own
  colours, amber for Workspace. The search is drawn as an input field, and the
  tab bar shows when it has focus.

### Fixed

- Plans and designs are saved where the project keeps them, or else in
  `docs/plans/` and `docs/specs/`, instead of a folder named after a plugin
  the user never installed.

## 0.12.0 - 2026-10-09

### Added

- OrganizaOne models take what the proxy says they take. Connecting reads each
  model's context window, whether it accepts images and PDFs, and its output
  cap from the proxy's model list (o1-gateway 9.6.0), instead of treating every
  model as text only. A model the list states as text only is not offered
  attachments, and requests never ask for more output than the plan allows.
  What the list states overrides a provider preset and a saved window. Any
  provider whose model list uses the same OpenRouter fields gets the same,
  including audio and video inputs when the list names them.
- Models on the Anthropic protocol receive only the images and PDFs they take;
  any other becomes a notice to the model, as on Chat Completions, instead of
  a request the endpoint refuses.
- Attachments given as a link are not sent to OrganizaOne, which fetches no
  files: a `data:` link goes inline, any other link becomes a notice to the
  model.
- `/stats limits` shows what an OrganizaOne key may still use: the plan and
  its spend, each request and token limit with its use, the caps on your own
  credentials, and when the daily limits reset. The same summary appears after
  connecting.
- A warning appears once when an OrganizaOne request or token window runs low,
  with when it refills, read from the headers of each answer.
- PDFs are sent to models that take them over the OpenAI Responses API as an
  inline `input_file`, as the Chat Completions and Anthropic protocols already
  did.

### Changed

- The exit summary's choices read "Keep open" and "Always show the summary on
  exit". The second starts checked, since the summary is showing; unchecking it
  and confirming stops showing the summary at exit. The two can now be checked
  together.

### Fixed

- The o1-gateway device code no longer stops with a raw cipher error when the
  encrypted secret file was saved under another host name or user (a renamed
  machine, or an o1-code home copied from elsewhere). The setup names the file
  and, after the user types `replace`, keeps it as
  `extension-secrets-v1.json.unreadable-<date>.bak` and saves the connection in
  a new one without asking for the fingerprints again. Opening a saved
  connection reports the same unreadable file instead of the cipher's message.
- Switching to another provider or sign-in method now forgets the login it
  replaced once the new one is saved: the saved key no remaining model uses,
  the copy of it exported to the session, and the o1-gateway connection when no
  remaining model goes through the tunnel. Moving between the OrganizaOne key
  and the o1-gateway device code no longer leaves a second entry for the same
  model reached the old way. A failed switch keeps the previous login.

## 0.11.3 - 2026-10-08

### Added

- `/plugins` and `/plugin` open the extension manager. Installed plugins with
  declared settings now have an editor for User and Project values, including
  inherited values and masked secret replacement. Parameter changes take effect
  after restarting the application.
- Marketplace details offer **Edit source**, separate from refreshing the store.
  Replacements are validated before saving; failed edits keep the original
  source, and installed plugins retain their existing origins.

### Fixed

- Opening the plugin manager in full-screen mode hides the conversation frame
  above it; closing the manager restores the conversation.
- Provider connection, authentication progress and connection errors also hide
  the full-screen conversation frame until authentication closes.
- Provider login model lists use the available terminal height, show the visible
  range and total, and scroll through the complete catalog without requiring a
  search. Page and first/last navigation retain selection and confirmation.
- Plugin settings preserve whitespace, quotes, comment markers, backslashes,
  tabs and multiline values when saved. Values that cannot round-trip through
  the settings file fail before replacing its contents.
- Plugin and marketplace editors fit the manager's actual available space,
  showing input continuation and save/cancel controls. Compact tabs and bounded
  marketplace previews keep actions visible on short terminals.
- Superseded marketplace responses no longer overwrite a newer detail or cached
  discovery result, and pending source edits remain locked through refresh.

## 0.10.4 - 2026-10-08

### Added

- Bare `/` opens recent commands and seven context categories. Categories and
  submenus support filtering, preserve their selection when returning, and keep
  commands that require arguments ready for editing in the prompt.
- The exit summary has configurable visibility, keep-open behavior, and timeout
  controls in `/config` and `/settings`.

### Changed

- The welcome screen distinguishes recent session names from their timestamps.
  Section headings use the brand color, and commands such as `/resume` use bold
  accent text so the option to continue an earlier session is easier to find.
- Selection panels fit their contents and available terminal height, with help
  beside the list on wide terminals and below it on narrower terminals.
- Interactive `/config` opens the settings editor. The editor uses more of the
  terminal width and includes Portuguese labels, descriptions, options, and hints.
- The session exit summary closes after five seconds by default. Pressing a regular key
  pauses the countdown; exclusive keep-open and hide choices are saved only after
  confirmation.
- The exit summary identifies the active connection's API protocol and recognized
  provider, including local servers, authentication by API key or browser account
  login, and the OrganizaOne connection-code tunnel.
- Update development test and frontend build tooling to patched versions, keeping
  the existing worker limits, SDK coverage thresholds, and generated report styles.

### Fixed

- Exit-summary shortcuts align with the checkboxes and have a blank line after
  the preferences, separating actions from their keyboard hints.
- Esc and Ctrl+C close the exit summary immediately without saving pending
  preferences; both shortcuts remain visible during the countdown and when paused.
- Long settings descriptions no longer expand the panel or hide its footer.
  Editing long values keeps the cursor and nearby text visible, and typing search
  queries in a burst preserves spaces without changing a setting.
- Custom answers to questions use the available width, retain up to three visible
  lines, and show the visible line range when scrolling through longer text.
- Run explicitly requested full CI suites after the fast gates pass, including
  when an optional documentation job is skipped.
- Reject account-login and connection-code providers in the Web Shell's API-key
  installation route, which cannot perform their dedicated connection flows.
- Keep terminal exit-summary and incremental-rendering controls out of the Web
  Shell's settings panel.
- Update the dependencies used for Git operations, shell quoting, MCP connections,
  HTTP transport, proxy address parsing, image decoding, and telemetry to address
  critical and high security advisories. Transitive overrides also cover affected
  brace expansion, YAML parsing, source maps, and browser compatibility data.
- Preserve the isolated Git environment used to download authenticated extensions
  with the updated Git library, while rejecting inherited Git configuration and
  executable configuration arguments before starting Git.

## 0.9.0 - 2026-10-06

### Added

- Pasted images show animated preparation feedback and elapsed time. Esc cancels
  preparation without losing the prompt; Enter waits until the attachment is
  ready. A failed preparation can be dismissed or retried by pasting again.
- Large text pastes show feedback with the amount received while being read.

### Changed

- Gateway connections use o1-connect 9.4.0 and no longer send a client-identifying
  User-Agent on external tunnel requests by default.
- Clipboard image extraction runs outside the main interface thread on Windows
  and macOS, keeping the terminal responsive when preparing large images.
- Ready attachments use a distinct accent color, a file icon, the file size,
  and a ready label. The selected attachment also has a background highlight.

## 0.8.0 - 2026-10-06

### Changed

- The session exit summary remains visible until a key is pressed. Space or a
  mouse click toggles **Do not show again**, which saves the preference on exit.
  Re-enable **Show Session Summary** in `/settings` to restore it.
- The activity chips sit directly above the input box, with a single blank row
  separating them from the conversation instead of blank rows on both sides.
- Attachments above the input show one per row, aligned under the label. A
  screenshot pasted from the clipboard shows the time it was taken
  (`screenshot 17:12`) instead of its generated
  `clipboard-1791251781717-47aee5f9-….png` name; any other file keeps its name,
  trimmed in the middle to 16 columns. The files on disk are not renamed.
- The working status is separated from the conversation by a blank row and an
  arrow. Recalled prompts show their position in the prompt history.
- The vendored o1-connect library supports ordered host failover from gateway
  connection codes, retaining the last responding host.

### Fixed

- Up and Down recall prompts at the first and last visual input rows instead of
  scrolling the conversation, and returning past the newest prompt restores the
  draft. Inside a multiline prompt, the arrows still move the text cursor.
- Conversation borders remain visible during streaming and scrolling at narrow
  terminal widths. Mouse selection excludes decorative borders while preserving
  literal border characters in the message text.
- The prompt's text wraps at the input box's inner edge — the whole terminal
  width minus border, padding and prompt — instead of at 90% of the width,
  which left a wide dead band on the right of every wrapped line.

## 0.6.0 - 2026-10-05

### Added

- **Sign in with your account** under OrganizaOne in `/auth`: O1-Code shows a code and opens the
  OrganizaOne sign-in page in your browser (or gives the address to open on any device); after you
  approve the device there, the token arrives by itself and the models are listed as with a key.
  Your password never passes through O1-Code. The token is a device key with an expiry: O1-Code
  warns in the last seven days, explains an expired or suspended key when the proxy refuses it,
  and forgets a removed device's credential and offers to sign in again.
- **o1-gateway device code** under OrganizaOne in `/auth`, for a network that intercepts TLS:
  paste the connection code from the OrganizaOne console (or the path to a kit's
  `o1-connect.code`), confirm every fingerprint it pins against the console's list, and O1-Code
  saves the connection in the OS keychain or an encrypted file. Each session then opens the proxy's
  pinned tunnel in-process and talks to it; a network that presents a key that is not pinned gets
  nothing. If the proxy stops accepting the device, O1-Code forgets the connection and asks for a
  new code. The daemon and the web shell list both entries as coming soon for now.

### Changed

- The OrganizaOne proxy is now o1-gateway (OrganizaOne AI Gateway), version 9.0.0, which renamed
  everything it exposes without keeping the old names. o1-code reads its account-limit headers
  under the new names (`x-o1gw-limit`, `x-o1gw-limit-reset`); the menu entry for the connection
  code is "o1-gateway device code" and its code starts with `o1gw1.`. A saved device token keeps
  working; nothing asks for a new login.

### Fixed

- The frame around the conversation is visible again on dark terminals whose background is close
  to the theme's own navy (Terminal.app's dark profiles among them): the frame colour sat at
  1.2:1 contrast against such backgrounds and disappeared, while the input's border stayed
  visible. The `rule` and `separator` colours of the dark and light themes now keep at least
  1.8:1 against every background they can land on, which also brings back the empty cells of the
  memory and context bars, the inactive activity dots, and the autocomplete box and unfocused
  input borders.

## 0.5.2 - 2026-10-04

### Changed

- Scrolling the conversation responds in the same frame: the first wheel tick or key of a burst
  moves the view at once and the rest of the burst is applied once per frame, for the mouse wheel
  and for Shift+↑/↓, PgUp/PgDn and the bare arrows on an empty prompt alike. The scrollbar shows
  only when you scroll, not while a response grows at the bottom.
- The repository now lives at `github.com/organizaone/o1-code`. Links in the interface
  (documentation, "report an issue", release notes), in the package metadata and in the
  documentation point there; the old address redirects.

## 0.5.1 - 2026-10-03

### Changed

- The terminal interface redraws only the lines that changed between frames instead of erasing and
  rewriting the whole screen on every spinner tick and streamed chunk. Terminals without
  synchronized output (GNOME Terminal, Ptyxis, Terminal.app) no longer flicker while a response
  streams, and the interface sends about a tenth of the data to the terminal. Resizing the terminal
  repaints the whole screen once, so no row is left behind. New setting `ui.incrementalRendering`
  (default `true`) and `O1CODE_INCREMENTAL_RENDERING=0` turn the previous behavior back on.

## 0.5.0 - 2026-10-02

### Changed

- A shell command or monitor whose `directory` is outside the workspace is no longer refused: it
  asks for approval, with a warning naming the directory (and where it really points, when it is
  a link). The question is asked even for a read-only command and in every mode but YOLO, which
  runs it; in Auto it goes to manual approval, never to the classifier. A `permissions.allow`
  rule that matches the command still auto-allows it.
- A daemon session remembers its approval mode: a change made in the session (`/session/:id/approval-mode`,
  ACP `session/set_mode`, or the mode given at creation) is recorded in its transcript and comes
  back on `/load` and `/resume` when the request names no mode; in Plan, the execution mode chosen
  for leaving it comes back too. A rewind keeps the mode of the branch it keeps.
- A subagent's frontmatter `hooks` fire only for that invocation of the subagent: its own tool
  calls and events, not the parent session's, a sibling's or a nested agent's, and two invocations
  of the same agent keep their hooks apart. `SubagentStart` and `SubagentStop`, fired by the parent,
  go to the hooks of the agent type they name. Hooks from settings, extensions and skills are not
  scoped and behave as before.

### Fixed

- A Claude session on the Anthropic protocol no longer fails with "Invalid signature in thinking
  block" after a tool call, turn after turn: signed thinking is kept byte for byte instead of
  having its surrounding whitespace trimmed.
- The startup cleanup of stale agent worktrees no longer deletes what git does not track: an
  untracked file, or an ignored one such as `.env`, keeps the worktree; dependency and build output
  (`node_modules`, `dist`, `coverage`, at any depth) and symlinked directories do not. The daemon's
  cleanup of deleted sessions follows the same rule.
- With several `PreToolUse` hooks, the most restrictive permission wins (deny, then ask, then
  allow) whatever their order and whichever field they used; a later hook's allow no longer
  overrides an earlier hook's deny.
- Command output that is not UTF-8 is decoded with the console's own code page (`chcp 866`, `1252`,
  `936`, …) before any statistical guess, which misread Cyrillic as Western text. A code page
  with no decoder (`437`, `850`, `852`) or a locale such as `C` falls back to the guess instead
  of failing the shell command.
- On Windows, the relaunch after an automatic update through npm's `o1-code.cmd` no longer fails
  with `'\"\"C:\...\o1-code.cmd\"\"' is not recognized`: the command line reaches `cmd.exe`
  verbatim. A launcher path holding cmd metacharacters skips the relaunch and keeps the update.
- The automatic update no longer fails when npm refuses to print its global configuration path
  (a UUID in the global prefix is enough): the path is read from npm's own child environment.
- When the automatic update fails, the message names the cause instead of only "try updating
  manually".
- The `<available_skills>` listing is sent only when the Skill tool is available: not when the
  tool is excluded from the session, and not to a subagent whose `disallowedTools` names it. The
  listing cost input tokens on every request for a tool the model could not call.
- The `additionalContext` a `PreToolUse` hook returns reaches the model with that call's result,
  whatever the decision: appended to the output of an allowed call, including one the user
  approved after an `ask`, and to the error of a denied one. Before, it was dropped.
- The endpoint stored with the vision and image model selectors is shown without its
  credentials: `/model --vision` and the daemon's provider status print `https://<redacted>@host`
  when the URL carries `user:password@`.
- `sed --quiet` and `sed --silent`, GNU's long forms of `-n`, are read as read-only like `-n`,
  so they run without a confirmation prompt; a script that writes a file is still a write.
- `web_fetch` falls back from its https upgrade to the http URL the caller gave when the https
  connection fails because the host or network is unreachable (`EHOSTUNREACH`, `ENETUNREACH`),
  and classifies a dual-stack host by any of its address attempts, not only the first one Node
  reports.
- An MCP server's OAuth discovery that advertises no client registration endpoint no longer
  discards the `registrationUrl` configured for that server; dynamic registration uses it.
- An ACP `session/update` snapshot too deep or too large for the channel's structure bound
  (available commands, current mode, session info) is dropped and logged without its payload,
  instead of closing the channel; the next snapshot of the same kind replaces it. Any other
  oversized notification still closes the channel.
- Pressing Enter while the completion dropdown is still loading ("Loading suggestions…" with an
  empty list) submits the typed prompt instead of being swallowed with nothing to accept.
- The `o1-code serve` daemon loads a workspace's settings for extensions without publishing that
  workspace's `.env` into the daemon's shared environment, without consuming the one-shot
  settings-corruption marker, and without parsing the settings of a workspace whose trust is not
  established.
- A process relaunched by the CLI's own supervisor (streaming, ACP and launches that need extra
  Node flags) exits at most two minutes after that supervisor is gone, instead of running on
  indefinitely when the host kills the supervisor and keeps the child's input open.
- ACP rewind no longer counts the turns the daemon adds when it delivers background
  notifications: they never produced a client-visible turn, and counting them shifted every rewind
  point after them.
- A session export stamps each text message with the uuid and timestamp of the record it came
  from. The message was written out only when the next message of another kind started, and by
  then the identity was read from that next record.

## 0.4.0 - 2026-09-30

### OrganizaOne

- The model list request to the proxy carries the same `X-Title: o1-code` and `O1Code/<version>`
  User-Agent as the model requests. The User-Agent's product name now comes from `brand.json`.
- A model is read as Claude's when the proxy's `owned_by` names Claude; a Claude model listed
  without `reasoning` still takes every level.
- On the Anthropic protocol, the effort stays within the levels the proxy listed for the model, and
  an effort switched off is sent as `thinking: {type: "disabled"}` (the proxy runs it at low)
  instead of being left out (the model's default). On the OpenAI protocol, a level the model does
  not list goes to the nearest one it does instead of being dropped.
- A 429 or 503 of the proxy's own (an account limit, a closed Claude window, a provider cooling
  down) whose wait is longer than 5 minutes stops the request with the reason and the time to try
  again, instead of waiting it out silently; shorter waits are retried as before. A 502
  `upstream_redirected` is no longer retried.
- On the Anthropic protocol, prompt usage through the proxy counts cache reads on top of the input,
  as the proxy reports them, so the context meter no longer under-counts.

### Changed

- `/auth` keeps one provider for conversation: connecting a provider replaces the conversation
  models of the others, so `/model` lists only the current provider. Image, voice and realtime
  routes stay, and so do saved keys.

### Fixed

- The first request after `/auth` no longer fails with 401 until a restart. The interactive process
  did not know which key variables it had exported from the credential store, so a newly saved key
  could not replace the old one.
- Copying a selection from the prompt input yields the typed text: no border or padding
  characters, soft-wrapped rows joined back, typed newlines kept. Selections elsewhere no longer
  copy cells past the edge of their region.

## 0.3.0 - 2026-09-29

### Agent

- Five new bundled skills: `tdd` (a test that fails first, for the stated reason, then passes),
  `debugging` (trace the cause before changing anything), `design` (settle the shape of a feature
  before its plan), `write-plan` (a plan with one verifiable task per step) and `execute-plan`
  (work the plan task by task, each committed on its own). `new-app` opens with `design`.
- The system prompt asks the agent to consult its skills before acting, to claim a result only
  from output seen after its last edit, and to treat a test that passes without the change as no
  proof; it enters plan mode when asked, when the request says to plan, or when the gaps are large.
  Every bundled skill's description says when to use it, so the listing reads as a menu.
- A headless run (`-p`) no longer ends with an empty result when the last turn was a tool call or
  a Goal update: the last report the agent wrote is kept, followed by the ended Goal's state.

## 0.2.2 - 2026-09-28

### Terminal interface

- An update of O1-Code stands out: a framed notice says it was installed and applies on the next
  run, or why it failed, instead of a plain status line. The first run of a new version shows
  what is new in it, with a link to the full release notes.
- The input keeps its borders aligned in GNOME Terminal and Ptyxis: the right border no longer
  moves one column in when the cursor is at the end of the line, and a session name set with
  `/rename` no longer breaks the top border.

## 0.2.1 - 2026-09-28

### Terminal interface

- A message you sent now stands apart from the reply and the tool rows: a brand-coloured bar runs
  down every line of it and its text is brand soft, instead of the same colour as everything else.
- `/model` sets the reasoning effort along with the model: ←/→ move along `default` and the
  tiers the highlighted model takes, and Enter applies both.
- `/effort` offers `default` first, which clears the saved tier so the model/provider decides;
  `/effort default` does the same. The effort picker is translated to Portuguese.
- The text in the input can be selected by dragging over it, like the conversation, and is copied
  on release. A click without a drag still places the cursor.
- While monitors run, the activity line shows `● monitoring (N)` next to `info`, `reading` and the
  others. While background work runs, the first ↑ from an empty input focuses it, with
  `enter open · ↑ history · esc back`; Enter opens the dialog, and ↑ goes on into history. ↓ no
  longer goes up to them. `/tasks` opens the same dialog instead of printing a list.

### Fixed

- Search works again after installing from npm. 0.2.0 shipped its bundled ripgrep without the
  execute permission, so every start warned "Ripgrep not available … EACCES" and fell back to the
  slower built-in grep. The package ships the binary executable again, the release refuses a
  tarball where it is not, and an install of 0.2.0 repairs itself on the next start.
- Connecting a provider: when checking the key timed out or hit a network error, the model step
  opened with no list and only going back to the key brought it. The model step now asks the
  provider again on its own, `ctrl+r` reloads the list at any time (the models already checked
  stay checked), and a list that cannot be read says so at the top of the step.

### OrganizaOne

- Requests to the OrganizaOne proxy name the agent: `X-Title: o1-code` and an `O1Code/<version>`
  User-Agent, instead of presenting as another client on the Anthropic protocol.
- The reasoning effort reaches the proxy on the OpenAI protocol as well: it is sent as
  `reasoning_effort`, the field the proxy reads, instead of a nested field it ignored.
- Connecting a provider keeps the reasoning efforts each model declares in the model list
  (`reasoning.efforts` and `reasoning.default`; a Claude model of the proxy takes every level),
  which is what sends the effort in the field the proxy reads. Providers connected before this
  release get it by connecting again with `/auth`.
- The footer shows `reasoning default` for a model that takes an effort when none was chosen.

### Documentation

- Every install instruction uses `@organizaone/o1-code@latest`, and the troubleshooting FAQ
  explains the automatic update and `/update` instead of rebuilding a clone.
- The npm package declares its Apache-2.0 license, and the README drops the badges a private
  repository cannot serve.

## 0.2.0 - 2026-09-28

### Terminal interface

- The message that started a turn shows the turn's state in its prefix column: a spinner while
  the agent has shown nothing yet, `❯` with `…` after the text once something appears, and `✓`
  when the turn ends. A cancelled or failed turn leaves `❯`.

### Documentation

- The README opens on what o1-code is and how to install it from npm, with a screenshot of the
  start screen and links to the feature documentation; building from source moved to
  `docs/developers/build-from-source.md`.
- The npm package ships its own README (`packages/cli/README.md`), written for the registry page.
- The Quickstart, the overview, the troubleshooting page and the uninstall page install from npm
  instead of a clone.

## 0.1.0 - 2026-09-27

The first release of o1-code, a coding agent for the terminal.

### Terminal interface

- A layout with a header (logo and shortcuts), the conversation, and an input and footer fixed at
  the bottom. The footer shows the approval mode, model and reasoning level, the git branch and
  diff, context use, turn tokens and turn time, and the request status.
- Adapts to the terminal width, down to under 80 columns, and falls back to plain symbols where the
  terminal cannot draw them. One cursor at the insertion point, Windows included.
- Tool calls, approvals, lists, dialogs, the start screen, provider retries and errors share one
  design. Queued messages show inside the conversation.
- Dark and light themes, a pixel logo, and an icon: the "O1" symbol at small sizes and "O1" over
  "CODE" from 48 px up. The logo animates once on the start screen (eight animations,
  `ui.logoAnimation` picks one, `random` by default, `off` disables).
- The interface follows the system language: English, Portuguese, Chinese, Traditional Chinese,
  German, French, Japanese, Russian and Catalan.

### Connect a provider

- Four entries: OrganizaOne, API key (one alphabetical list: Alibaba Cloud, Anthropic, DeepSeek,
  Google Gemini, Kimi, MiniMax, ModelScope, OpenAI, xAI, Z.AI), Local (Ollama and LM Studio
  detected on their ports, or another local server) and Custom (any URL, OpenAI-compatible or
  Anthropic). The Web Shell offers the same.
- API keys live in `~/.o1-code/credentials/`, one file per provider, never in `settings.json`;
  `o1-code auth logout <provider-id>` forgets a saved key.
- The API key is checked with the provider before moving on. A refused key stays on its step with
  the reason; pressing enter again on it moves on anyway, for keys that can chat but cannot list
  models.
- The models step lists what the provider serves (Gemini included), with search, checkboxes and a
  field for other IDs; ctrl+r asks again when the list cannot be read and keeps what was chosen.

### Agent

- Reads and edits files, runs commands, searches the web, and asks for approval according to the
  approval mode.
- Skills, hooks, MCP servers, subagents, extensions and custom commands. Installs extensions from
  Claude Code, Gemini, Qoder, Codex and Grok Build plugins and their marketplaces.
- `/commit` turns the working tree into one commit per logical change, in the repository's own
  message style, and asks before each commit; it never pushes. `/finish` closes a change: build,
  lint, scoped tests, a docs check and the version step when the project declares one; it reports
  what ran and what did not, and hands over to `/commit`.
- Goals stop repeating a failed fix (a rethink after the second failure, a new strategy on the
  fourth, then a block report with options and one closed question), commit per verifiable slice
  and never push unless allowed, name a scope change instead of absorbing it, and an approved plan
  can be run as a Goal from the plan dialog.
- The system prompt carries eight working-discipline rules: stop and rethink after a second failed
  fix, search every reference form on a rename, check references before deleting, watch long
  operations, sub-agent hygiene, edit with the editing tools, leave shared stateful resources
  alone, and scope test runs to the change.
- `o1-code -p` runs one prompt headless, for scripts and CI.
- `o1-code serve` runs a local daemon with a REST API and the Web Shell, a browser interface.
- Editor companions for VS Code and Zed.

