# Desktop app

The desktop app is O1-Code in a window of its own, for Windows. It brings everything it needs: no
terminal, no Node.js and no separate O1-Code. It uses the same settings,
accounts and sessions as the terminal.

## Install

Download `o1-code-desktop-<version>-win-x64.exe`, for 64-bit Windows, from the [latest
release](https://github.com/organizaone/o1-code/releases/latest) and run it. It installs for your
user only, without administrator rights. The installer is not signed, so Windows may say that it
protected your PC: choose **More info** and then **Run anyway**.

There is no desktop app for macOS or Linux yet; use O1-Code in the terminal there.

## Folders

The app opens with no folder, ready for a conversation. To work on a project, choose **File > Open
Folder**. The app opens in that folder from then on.

Scheduled tasks and goals always belong to a folder. Without one, they use a folder of the app, which
the sidebar shows once it has sessions.

## Updates

The app looks for a new version when it starts and every four hours, downloads it in the background
and tells you when it is ready:

- **Restart Now** closes the app, installs the version and opens it again. If something is running,
  the app asks first.
- **Later** installs it when you quit. Opened again before that is done, the app says so and closes, or
  Windows does not find it for a moment; try again in a minute or two.

To look right away, choose **Check for Updates** in the **Help** menu. `o1-code update` is for the
terminal and does not touch the app.

## When something goes wrong

**Help > Open Logs** opens the folder with the app's logs, which also hold what the updates did. When
the app cannot start, its message offers to try again, to choose another folder or to open the logs.

Quitting the app stops what it is running; it asks before interrupting work in progress. Commands
typed with `!` are off in the app, because a phone connected to it could use them too.
