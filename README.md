# Inkwell Studio

A Windows app for making graphic novels. Claude and ChatGPT work side by side, and everything is saved to the Obsidian vault you choose for each project.

## Install

1. Open [Releases](https://github.com/jmmcglothin-byte/InkwellStudio/releases/latest) and download `Inkwell-Studio-Setup`.
2. Run it. Windows may say it doesn't recognize the app, because the installer isn't signed with a paid certificate. Choose **More info**, then **Run anyway**.
3. Connect your subscriptions. No API keys are needed.
   - **Claude (Pro or higher):** install Claude Code, run `claude` in PowerShell, and sign in with your Claude subscription.
   - **ChatGPT (Plus or higher):** install Codex, run `codex`, and sign in with ChatGPT.
   - Open Settings in the app. Both should say "Connected through your plan".
4. Add a project and pick its vault. Projects and settings from the earlier browser version appear by themselves.

## Updates

The app checks for a new version when it opens and every six hours. It downloads in the background, then **Restart to update** appears at the top. That saves everything to your vault, closes the app, installs the update and opens the app again. If something can't be saved, the app tells you before it restarts. You can also check in Settings.

If you ignore the button, the update installs the next time you close the app.

## Uninstall

Use **Settings > Apps > Installed apps** in Windows. Your vault, media and app settings stay on the computer. The settings are in `.graphic-novel-studio` in your user folder.

## Running on your subscriptions

The app runs Claude Code and Codex on this computer, using the sign-ins you made in them. It never sees your passwords.

- **Limits:** work counts against the same plan limits as your Claude chats and other Codex use. Settings shows what is left of your ChatGPT limits.
- **At a limit:** the app pauses, says when the limit resets, and continues by itself if the app and computer are still on. You can also choose **Stop waiting** and continue later.
- **Credits:** before each ChatGPT job, the app checks your limits. It stops at 5% left, so a job doesn't run over into credits.
- **Claude extra usage:** keep it turned off in your Claude account settings. If it is on, the app stops as soon as Claude Code reports paid use, but that request may already have been charged.
- **Models:** the Images page and Settings have a ChatGPT model menu and sliders for ChatGPT thinking, Claude model and Claude thinking. Changes are used from the next request on, for every project. Claude Fable is left out, because on Pro it is paid for with credits.
- **API sign-ins:** if either program is signed in with an API key, the app refuses to use it.
- **Pictures:** Codex chooses the exact size, usually about 936 x 1664. ChatGPT draws one picture at a time.

You can switch to API keys in Settings. Those are charged per use, on top of your subscriptions.

## Series production

If the vault has `06 Production/ChatGPT Panel Brief Prompt.md` and `06 Production/Panel Production Rules.md`, the app follows them. It reads both notes each time you open the project, so your changes there carry through. Restart the app or reopen the project after editing them.

When you create the project, choose the vault folder itself, such as `C:\Vaults\My Series`, and a media folder outside it. Also add an ElevenLabs API key in Settings to record voices.

**Project notes** is the first tab. It has three pickers, and each one points to a note in this project's own vault:

- **Master plan:** the story plan. Starts as your roadmap note in `04 Episodes`.
- **Rules:** starts as `06 Production/Panel Production Rules.md`. The rules win over everything else.
- **What we've learned:** starts as `06 Production/Lessons Learned.md`.

Under the pickers is a list of the other notes the app reads: the master prompt, Claude Instructions, camera settings, style and anatomy, voices, captions and open decisions. Your rules and instructions all live in the vault. If a project has no `06 Production/Claude Instructions.md` yet, the app writes the starting text there, and uses that note from then on.

The app reads them again before every request, so an edit in Obsidian counts right away. Claude checks all work against them. ChatGPT gets them when it writes scripts, shot lists and master plans. For each picture, Claude turns the lessons that matter into a few short directions. When you finalize an episode, Claude suggests new lessons from the corrections you made, and you choose which to save. You can also add one yourself.

Every project uses the same layout:

| Folder | What goes there |
|---|---|
| `00 Inbox` | Anything not sorted yet |
| `01 Series` | Series bible, timeline, open decisions |
| `02 Characters`, `03 Locations` | Cast and places |
| `04 Episodes` | Roadmap, series plan, one folder per episode |
| `05 References` | Approved art, `Inbox`, `Logo` |
| `06 Production` | Rules, Lessons Learned, master prompt, `Voices`, `Workflows` |
| `07 Templates`, `99 Archive` | Blank forms and old material |
| `Finalized` | The finished videos: `Finalized/Season 01/Episode 01 - Title.mp4` |

When you finalize an episode, the app looks for its finished video in the episode's vault and media folders and copies the one you choose into `Finalized`. The original stays where it is. The Episodes list shows a preview of each final video. Click it to watch the video in the app.

Every finalized episode also gets a cover with the logo, season, episode number and name. It is saved as `Episode 01 Cover.jpg` beside the episode's notes and stored inside the finished MP4, so folders show it as the preview. The video itself is not changed. The logo and words stay clear of the areas YouTube Shorts and TikTok cover with buttons, so the same picture can be uploaded there as the cover. To use a different moment or picture, open the preview and choose **Change cover**. If you replace a finished video later, the older one moves to `99 Archive/Finalized`.

**Start a new series** and **Add an existing vault** (with "Set it up like...") create this layout and copy the rules, lessons and prompts from a project you already have. After that, each project keeps its own. Changes in one do not change the others.

**Series plan** holds a short entry for every episode, one arc at a time. It reads the arcs from the roadmap note in `04 Episodes`. For each arc, Claude writes the request from your notes, ChatGPT writes the entries, and Claude checks them and sends corrections back once. You edit and approve. Approved arcs are saved in `04 Episodes/Series Plan`, and you can edit them in Obsidian. Anything your notes leave open is marked as your call. You can also paste a plan you made elsewhere.

**Start a new series**, on the projects screen, creates a new vault folder with your production workflow and its own prompts. You describe the series, ChatGPT writes the foundation (bible, timeline, cast, places, arcs and fixed looks), Claude checks it, and you approve it. Then open the folder in Obsidian with "Open folder as vault".

1. **Script:** when you create an episode, Claude writes the request from its plan entry, your decisions, the story facts and the last ending. ChatGPT writes the script, and Claude checks it and sends corrections back once. You can ask for changes or paste your own.
2. **References:** Claude looks through your vault art, picks a few images every panel should follow, and lists any the script needs but you don't have. ChatGPT makes those, you review them like panels, and approved ones save to `05 References/Inbox`. Every finished panel you approve, in any episode, joins one library for the whole series. Before each drawing, Claude reads the shot and chooses from that library and your vault art, so later episodes match earlier ones. Use **Add panels from earlier episodes** for panels made before the app, such as Episode 01. OpenAI accepts 16 images per drawing at most. You can turn this off and choose them yourself.
3. **Shot list:** ChatGPT runs Prompt 1. You answer its questions and approve.
   If your Prompt 1 has a master plan stage, ChatGPT then writes the episode master plan, Claude checks it against earlier episodes, and you approve it. It is saved as `Episode 0X Master Plan.md`. The app warns you if you try to draw before that.
4. **Images:** ChatGPT makes each panel in its own new chat, behind the scenes. Finished art appears under Pending artwork. Click a panel to see it large, then ask for a change or choose **Approve for final review**.
   - Claude checks the art. If it finds a real problem, it writes a correction, ChatGPT makes it, and the panel returns to Pending artwork.
   - When the art passes, Claude writes custom prompts for the parallax layers and ChatGPT makes them.
   - Claude reviews the layers and sends new prompts back until they pass, for up to 3 rounds. Then you decide.
5. **Briefs:** ChatGPT runs Prompt 2 for each panel. The app checks the exact words, length, movement and camera range.
6. **Voices:** two takes per line with your approved voices. You listen and pick.
7. **Transitions:** ChatGPT runs Prompt 3 for the whole episode.
8. **Hand-off:** gathers everything in a `For Claude` folder. The app does not render video. Claude builds it from that folder in a Claude chat.

When the finished video is approved, press **Finalize episode**. Claude drafts the story facts later episodes must match and how the episode ended. You edit them, and the app adds the facts to the master prompt. If later entries in the series plan no longer fit, Claude suggests changes and you choose which to keep. **Finalize and start** then opens the next episode with its plan entry, the previous ending, the new facts and your always-used references already in place.

In the vault, the app writes to `04 Episodes/Season 0X/Episode 0X - Title/`: the production plan, one note per panel, and the transition plan. Approved references go to `05 References/Inbox`. It changes the master prompt only when you press **Add to master prompt**. If a note changed in Obsidian, the app saves its version beside it.

**Prompts and rules** shows everything both assistants follow: the three ChatGPT prompts, Claude's instructions for each task, and the Panel Production Rules. Edits save to your vault. Saving a prompt raises its version and adds a line to its history. The first time you edit Claude's instructions, the app creates `06 Production/Claude Instructions.md`.

Every image, correction and review counts against your plan limits, or is charged to your API accounts if you use keys. A panel with one correction round can use five or more images.

The sections below describe ordinary comic projects. The file protections apply to both.

## Project logo

The top of the side bar shows the open project's logo. Save an image named after the project, such as `My Series Logo.png`, anywhere in its vault and it appears by itself. SVG, PNG, WebP, JPG and GIF work. You can also click the logo spot to add one. Until there is a logo, the project's name is shown. If several match, the newest is used.

## What goes in your vault

Everything is in the project folder you choose, such as `Graphic Novels/My Book`:

- `Story Bible/`: characters, world and art style
- `Script.md`: your script
- `Pages/`: one note per page, with its panels, dialogue, prompts and art
- `Art/`: drawings and uploads. New versions never replace old ones.
- `Drafts/`: assistant replies you save
- `Copies/`: your version of a note, when it also changed in Obsidian

You can edit these notes in Obsidian too. In page notes, keep the `## Panel 1` headings and labels such as `**Dialogue:**`.

## How your files are protected

- The app reads and writes only inside the vault you chose. For a series, it also uses the media folder. It skips hidden files and Obsidian's settings.
- Assistants can't change your notes. Text is saved only when you save or approve it. In comic projects, drawing or adding art also saves that page.
- If a note changed in Obsidian after you opened it here, the app stops and asks instead of overwriting it.
- The app never deletes vault files. Before it replaces a note, it keeps the old version in `.graphic-novel-studio/backups` in your home folder.
- API keys, if you add any, are stored unencrypted in `.graphic-novel-studio/settings.json` in your home folder. Don't share that file.

## Closing the app

Choose **Save and exit** in the side bar. It saves everything to the vault, tells you what was saved, and stops the app. If you just close the window, or the computer shuts down:

- Unsaved note edits are written to their notes as soon as the page closes, or the next time the app starts. If the note also changed in Obsidian, your version goes to `App Backup` instead.
- Unfinished edits to prompts and rules go to `App Backup` as separate notes. They never replace your working prompts by themselves.
- Work in progress is copied to `App Backup` a few seconds after each change: every episode's script, shot list, briefs and transition plan, and the assistant chat.

`App Backup` is in `06 Production` for a series, or in the project folder for a comic. Pictures and voice takes stay in the media folder, because the production rules keep them out of the vault. Back that folder up too.

## What is sent to the AI companies

Each message sends the conversation and the notes ticked under "Notes to include" to whichever assistant you ask. Drawing sends the prompt, style notes and reference images to OpenAI. In a series, script writing also sends your series bible, timeline, cast and roadmap, including spoilers, to OpenAI. Recording sends the line to ElevenLabs.

## Not included yet

- Speech balloons you can place and drag. Print shows dialogue in a strip at the bottom of each panel.
- Print-ready CMYK files with bleed.
- Phone use. The app and the vault must be on the same computer.

## Building the video

The **Video** stage works once an episode's images are finished. Claude plans each panel, the app cuts out the layers and draws the shot with WebGL on the graphics card, and Claude checks still frames. Approving it encodes an H.264 MP4 with AAC sound, using the graphics card's encoder where the computer offers one.

New effects are small pieces of GLSL. Approved ones are saved as notes in `06 Production/Effects Library` in the vault. Your own sounds go in `06 Production/Sounds` as MP3 or WAV files.

The app uses [OpenCV.js](https://github.com/TechStark/opencv-js) (Apache 2.0), [Mediabunny](https://mediabunny.dev) and its AAC encoder (MPL 2.0, with FFmpeg code under the LGPL), and the Permanent Marker font (Apache 2.0).

## Working on the app

`npm install`, then `npm start` opens it from the source. `npm run browser` runs it in a normal browser instead.

To release: raise `version` in `package.json`, add a section to `CHANGELOG.md`, and push to `main`. GitHub builds the installer, tests installing, updating, closing and uninstalling on Windows, and publishes it only if every check passes.
