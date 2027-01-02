# O1-Code Keyboard Shortcuts

This document lists the available keyboard shortcuts in O1-Code.

## General

| Shortcut                       | Description                                                                                                                                                                                                                                        |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Esc`                          | Close dialogs and suggestions. With an empty prompt, cancel an ongoing request; when idle outside IDE mode, press twice to open the rewind selector.                                                                                               |
| `Ctrl+C`                       | Cancel the ongoing request and clear the input. Press twice to exit the application.                                                                                                                                                               |
| `Ctrl+D`                       | Exit the application if the input is empty. Press twice to confirm.                                                                                                                                                                                |
| `Ctrl+L`                       | Clear the screen.                                                                                                                                                                                                                                  |
| `Ctrl+O` / `Alt/Option+T`      | Toggle expanded detail mode: expand or collapse all thinking blocks and tool outputs inline. Press again to collapse. When `ui.useTerminalBuffer` is off, toggling redraws the full conversation with untruncated output into terminal scrollback. |
| `Ctrl+S`                       | Stashes non-empty input for the current project and restores it on the next launch. With empty input, allows long responses to print fully, disabling truncation. Use your terminal's scrollback to view the entire output.                        |
| `Ctrl+T`                       | Toggle the display of tool descriptions.                                                                                                                                                                                                           |
| `Alt/Option+M`                 | Toggle Markdown output between rich rendered previews and raw/source mode. On macOS, the terminal must send Option as Meta.                                                                                                                        |
| `Shift+Tab` (`Tab` on Windows) | Cycle approval modes (`plan` → `default` → `auto-edit` → `auto` → `yolo`)                                                                                                                                                                          |

## Input Prompt

Pasting an image shows preparation feedback above the input. While preparation
is running, Enter waits and Esc cancels it without clearing your draft. If
preparation fails, paste again to retry or press Esc to dismiss the error. Ready
attachments show a file icon, an accent color, and their size when available.
Large text pastes show the amount received while being read.

| Shortcut                                              | Description                                                                                                                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `!`                                                   | Toggle shell mode when the input is empty.                                                                                                                                                                   |
| `?`                                                   | Toggle keyboard shortcuts display when the input is empty.                                                                                                                                                   |
| `/`                                                   | Open slash-command completion.                                                                                                                                                                               |
| `@`                                                   | Open completion for files, folders, and other context.                                                                                                                                                       |
| `Space` (empty prompt)                                | Start voice dictation when it and a voice model are configured; hold or tap behavior follows `general.voice.mode`.                                                                                           |
| `Ctrl+Enter` / `Cmd+Enter` / `Shift+Enter` / `Ctrl+J` | Insert a newline.                                                                                                                                                                                            |
| `Down Arrow`                                          | Move down within multiline input; at the last visual row, recall a newer prompt or restore the draft after the newest.                                                                                       |
| `Enter`                                               | Submit the current prompt. While a response is running, steer the current turn.                                                                                                                              |
| `Ctrl+Q`                                              | Queue the current prompt or command for the next turn instead of steering; it runs after O1-Code returns to idle.                                                                                            |
| `Up Arrow`                                            | Move up within multiline input; at the first visual row, recall an older prompt. The input border shows `history 1/50`, newest first. Scroll the conversation with the mouse, Page Up/Down or Shift+Up/Down. |
| `Meta+D` / `Meta+Delete` / `Ctrl+Delete`              | Delete the word to the right of the cursor.                                                                                                                                                                  |
| `Tab`                                                 | Autocomplete the current suggestion if one exists.                                                                                                                                                           |
| `Ctrl+A` / `Home`                                     | Move the cursor to the beginning of the line.                                                                                                                                                                |
| `Ctrl+B` / `Left Arrow`                               | Move the cursor one character to the left. While the `@` completion menu shows category tabs, use `Ctrl+B` (the arrow switches tabs).                                                                        |
| `Ctrl+C`                                              | Clear the input prompt                                                                                                                                                                                       |
| `Esc` (double press)                                  | Clear the input prompt.                                                                                                                                                                                      |
| `Ctrl+D` / `Delete`                                   | Delete the character to the right of the cursor.                                                                                                                                                             |
| `Ctrl+E` / `End`                                      | Move the cursor to the end of the line.                                                                                                                                                                      |
| `Ctrl+F` / `Right Arrow`                              | Move the cursor one character to the right. While the `@` completion menu shows category tabs, use `Ctrl+F` (the arrow switches tabs).                                                                       |
| `Ctrl+H` / `Backspace`                                | Delete the character to the left of the cursor.                                                                                                                                                              |
| `Ctrl+K`                                              | Delete from the cursor to the end of the line.                                                                                                                                                               |
| `Ctrl+Left Arrow` / `Meta+Left Arrow` / `Meta+B`      | Move the cursor one word to the left.                                                                                                                                                                        |
| `Ctrl+N`                                              | Row down, then snap to end, then history next.                                                                                                                                                               |
| `Ctrl+P`                                              | Row up, then snap to start, then history prev.                                                                                                                                                               |
| `Ctrl+R`                                              | Reverse search through input/shell history.                                                                                                                                                                  |
| `Ctrl+Y`                                              | Retry the last failed request.                                                                                                                                                                               |
| `Ctrl+Right Arrow` / `Meta+Right Arrow` / `Meta+F`    | Move the cursor one word to the right.                                                                                                                                                                       |
| `Ctrl+U`                                              | Delete from the cursor to the beginning of the line.                                                                                                                                                         |
| `Ctrl+V` / `Option+V` (Windows: `Alt+V`)              | Paste clipboard content. If the clipboard contains an image, it will be saved and a reference to it will be inserted in the prompt.                                                                          |
| `Ctrl+W` / `Meta+Backspace` / `Ctrl+Backspace`        | Delete the word to the left of the cursor.                                                                                                                                                                   |
| `Ctrl+X`                                              | Open the current input in an external editor.                                                                                                                                                                |
| `Ctrl+Z`                                              | Undo the last input edit.                                                                                                                                                                                    |
| `Ctrl+Shift+Z`                                        | Redo the last undone input edit.                                                                                                                                                                             |

## Change the shortcuts

Write the shortcuts you want in `~/.o1-code/keybindings.json` and restart O1-Code. Each line has the name of an
action and its key, a list of keys, or `null` for no key:

```json
{
  "clearScreen": "ctrl+k",
  "openExternalEditor": ["ctrl+x", "f4"],
  "retryLast": null
}
```

`/keybindings` lists the actions you can change, the keys they have now, and anything in the file that was
ignored. What you write replaces the default keys of that action. A key you give to one action leaves the action
that had it: in the example, `Ctrl+K` clears the screen and no longer deletes to the end of the line. The help
screens and the hints show the new keys.

| Action                     | What it does                                          |
| -------------------------- | ----------------------------------------------------- |
| `clearScreen`              | Clear the screen                                      |
| `historyUp`, `historyDown` | Walk the prompt history                               |
| `killLineRight`            | Delete to the end of the line                         |
| `openExternalEditor`       | Open the input in an external editor                  |
| `pasteClipboardImage`      | Paste the clipboard, with its image                   |
| `promoteShellToBackground` | Move the running shell command to the background      |
| `queueMessage`             | Queue the prompt for the next turn                    |
| `retryLast`                | Retry the last failed request                         |
| `reverseSearch`            | Search the history                                    |
| `scrollUp`, `scrollDown`   | Scroll one line                                       |
| `pageUp`, `pageDown`       | Scroll one page                                       |
| `scrollHome`, `scrollEnd`  | Scroll to the beginning or to the end                 |
| `showMoreLines`            | Stash the input, or print long responses in full      |
| `toggleIDEContextDetail`   | Show or hide the details of the editor context        |
| `toggleRenderMode`         | Switch between rendered and raw Markdown              |
| `toggleShellInputFocus`    | Move the keyboard between the shell and the prompt    |
| `toggleThinkingExpanded`   | Show or hide the thinking and the output of the tools |
| `toggleToolDescriptions`   | Show or hide the descriptions of the tools            |

A key is a letter with `ctrl` or `alt` (also written `option` or `meta`), a function key from `f1` to `f12`, or
`pageup` and `pagedown`. `shift` can go with any of them, except with `alt` and a letter. The scroll actions can also keep their own keys, such as
`shift+up` and `ctrl+home`. Some terminals send `Ctrl+Shift` and a letter as `Ctrl` and the letter; if a key does
nothing, try another one. On macOS, the terminal must send Option as Meta for the `alt` keys.

A key you choose does only what you chose, on every screen: `Alt+Y`, for example, no longer counts as `y` in a
question.

Some keys are reserved, because the prompt, the dialogs or the terminal already use them: `Ctrl` with A, B, C, D,
E, F, H, I, J, L, M, N, P, R, U, W or Z, and `Alt` with B, C, D, F, J, K or V. An action whose default is one of
them can keep it. The keys that insert a newline, answer approvals, cancel, submit and quit cannot be changed.

With `--safe-mode`, O1-Code ignores the file. The list of agents keeps its own keys. The descriptions in `/settings`
and the warning of a command about to time out name the default keys.

## Foreground Shell

These shortcuts apply while an interactive foreground shell command is running.

| Shortcut                            | Description                                                                                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Ctrl+F`                            | Toggle keyboard focus between the shell and the prompt. When no shell is running, `Ctrl+F` moves the prompt cursor right.                                      |
| `Ctrl+Shift+Up` / `Ctrl+Shift+Down` | Scroll the focused shell up or down.                                                                                                                           |
| `Ctrl+B`                            | Promote the shell to a background task. The child keeps running, the agent's turn unblocks, and the shell appears in `/tasks` and the Background tasks dialog. |

## Background tasks dialog

Focus the Background tasks pill in the activity line above the input (use `Down Arrow` from an empty composer — this moves through the live-agent panel and, if present, the Arena tab bar first) and press `Enter` to open the dialog. It lists background agents, shells, monitors, workflow runs, and memory dreams.

| Shortcut                  | Description                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Up Arrow` / `Down Arrow` | Move the selection between tasks.                                                                                                                        |
| `Enter`                   | Open the detail view for the selected task.                                                                                                              |
| `x`                       | Stop the selected task (abandon a paused agent). A foreground agent that blocks your turn needs a second `x` to confirm.                                 |
| `r`                       | Resume the selected paused agent.                                                                                                                        |
| `p`                       | Cooperatively pause or resume the selected background workflow run. No new agents start while paused, but script code between agent calls keeps running. |
| `s`                       | Save the script of a finished (completed, failed, or cancelled) workflow run (detail view only).                                                         |
| `Left Arrow` / `Esc`      | Return to the list from the detail view, or close the dialog.                                                                                            |

## Suggestions

| Shortcut                | Description                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `Down Arrow` / `Ctrl+N` | Navigate down through the suggestions.                                                                                              |
| `Tab` / `Enter`         | Accept the selected suggestion.                                                                                                     |
| `Up Arrow` / `Ctrl+P`   | Navigate up through the suggestions.                                                                                                |
| `Right Arrow`           | Switch to the next completion category when category tabs are shown. Also accepts a ghost-text suggestion when the prompt is empty. |
| `Left Arrow`            | Switch to the previous completion category when category tabs are shown.                                                            |

> Note: while the `@` completion menu is showing category tabs, `Left Arrow` and
> `Right Arrow` switch categories instead of moving the cursor. Press `Esc` to
> dismiss the menu first if you need to move the cursor. `Alt/Option+Arrow` word
> movement is unaffected.

## History Search

Press `Ctrl+R` to search prompt history, or shell history while shell mode is active.

| Shortcut                     | Description                                                |
| ---------------------------- | ---------------------------------------------------------- |
| `Up Arrow` / `Down Arrow`    | Navigate through matching history entries.                 |
| `Left Arrow` / `Right Arrow` | Collapse or expand a long selected entry.                  |
| `Tab`                        | Accept the selected entry into the prompt without sending. |
| `Enter`                      | Submit the selected entry.                                 |
| `Esc`                        | Close history search.                                      |

## Radio Button Select

| Shortcut                      | Description                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Down Arrow` / `j` / `Ctrl+N` | Move selection down.                                                                                          |
| `Enter`                       | Confirm selection.                                                                                            |
| `Up Arrow` / `k` / `Ctrl+P`   | Move selection up.                                                                                            |
| `1-9`                         | Select an item by its number.                                                                                 |
| (multi-digit)                 | For items with numbers greater than 9, press the digits in quick succession to select the corresponding item. |

## History scrollback

The conversation history scrolls inside O1-Code (`ui.useTerminalBuffer`, on by default), so these keys replace the terminal's own scroll.

| Shortcut        | Description                                                                     |
| --------------- | ------------------------------------------------------------------------------- |
| `Shift+Up`      | Scroll history up one line.                                                     |
| `Shift+Down`    | Scroll history down one line.                                                   |
| `PgUp`          | Scroll history up one page (viewport height).                                   |
| `PgDn`          | Scroll history down one page (viewport height).                                 |
| `Ctrl+Home`     | Jump to the top of the conversation.                                            |
| `Ctrl+End`      | Jump to the bottom (and re-engage live auto-follow).                            |
| **Mouse wheel** | Scroll history (3 lines per tick). Requires `ui.mouseTracking` (on by default). |

With `ui.mouseTracking` on (the default), drag to select text, double-click a word or triple-click a line; the selection is copied when you release the mouse. Click a link to open it, or right-click for a menu. Hold `Shift` (`Option` on macOS) while dragging to use the terminal's own selection, or set `ui.mouseTracking` to `false` to give the mouse back to the terminal.

## IDE Integration

| Shortcut | Description                       |
| -------- | --------------------------------- |
| `Ctrl+G` | See context CLI received from IDE |
