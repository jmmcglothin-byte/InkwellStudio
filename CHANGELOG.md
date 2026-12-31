# Changes

## 2.5.0

- New section, Production Handoff: questions, decisions and approvals shared by you, Dot and Claude, one record for everyone.
- Every save goes out by itself to a private GitHub repository, and changes from the others appear by themselves. The app looks when it opens, when you open the section, before every save, and in the background.
- It shows Pending sync, Synced, Offline or Conflict. Saves made without a connection wait on this computer, even across a restart.
- Dot can be asked from inside the app on your ChatGPT plan, and the reply is saved for you. A reply that was cut off is never saved.
- Only you can approve, and only in this app. Syncing never approves anything, and approved decisions are added to your vault in Creative Direction, Approved Handoffs.
- Two answers written at the same time are both kept, and you choose one. A public repository is always refused.

## 2.4.0

- ComfyUI can now draw, on your own computer. Pictures are free, use none of your ChatGPT plan, and usually take well under a minute each. Nothing leaves your computer.
- Settings, Models, has a new choice, “Who draws”: ChatGPT for everything, Comfy for everything, or ChatGPT for new pictures and Comfy for changes and parallax layers. ChatGPT stays the default.
- Claude turns each job into words the Comfy model understands, and picks the references that matter. For new pictures Comfy can draw up to four takes, and Claude picks the best one.
- Characters you have trained can be named in Settings. Their training is used whenever that name is in the shot.
- If ComfyUI is closed or missing a model, the app says exactly what to do, and never switches to ChatGPT by itself.

## 2.3.2

- You can now add your own picture as a panel's second position. Before, only finished art could take one.
- Both places also have a menu of the pictures in your vault's Inbox folder, so a picture saved there can be added without finding the file. Your vault's copy stays where it is.

## 2.3.1

- Faces and hair in finished art now come from your character sheets, never from the rough head in a sketch.
- Every new drawing is first checked for likeness, with the portraits in view, including the one whose expression fits the moment.

## 2.3.0

- Character art now gets clear directions for hands: finger count, thumbs, proportions and which fingers can be seen. This covers portraits, turnarounds, wardrobe and marks, and new character references in an episode.
- Before the storyboard, Claude names the panels where a photo of the hands would help and describes the photo to find or take. You see it on the storyboard and in the Pose box.

## 2.2.3

- Objects in finished art now follow your finished episodes and references. A sketch only settles where an object is and how big it is, so its rough shapes no longer replace the real thing.

## 2.2.2

- Decisions passed on from a chat now count when the app's window is hidden or minimized. Before, a question could close without its answer being saved.

## 2.2.1

- A sketch plan can no longer go missing without a word. If Claude's plan can't be read, the panel's history says so.
- Claude corrects a sketch once at most, and only for mistakes a reader would notice. It respects what you approved in the storyboard.

## 2.2.0

- New Claude connector. Claude can see your progress, show you sketches and art in a chat, start and change drawings, and pass on your decisions. Turn it on in Settings, then save and install the connector once. It needs no key.
- Approvals from a chat need your own words, which are kept in the panel's history. Claude can't see or fill in keys.
- Sketch plans now settle the arm path, thumb side, visible fingers and size of every hand.
- Closing a panel window quickly no longer leaves the next one cut off.

## 2.1.0

- Hard panels now start with a black-and-white construction sketch. It settles the camera, bodies, hands and points of contact before any finished art is drawn.
- Approve, reject or change a sketch. Every version is kept. A separate close-up of the hands is there when you need one.
- The approved sketch is locked and leads the final art. Claude compares the two and shows every difference it finds.
- See the sketch and the final art side by side, or lay one over the other.
- Clear statuses: Sketch Needed, Sketch In Review, Sketch Approved, Final Art In Review, Final Art Approved.
- Final art is drawn one panel at a time and waits for your approval. You can switch this off on the Images step.
- Save an approved sketch to the pose catalog, for the body position only.
- Sketches and a note about them are saved with the episode in your vault. Finished panels stay as they are.

## 2.0.1

- The picture behind the Spatial look now uses finished panels saved in your vault, instead of a cover whose lettering showed through.

## 2.0.0

- **Two new looks, each in light and dark.** Spatial has see-through glass panels floating over your own finished art, which follows the episode you are working on. Neomorphism has smooth raised and pressed shapes on one soft surface.
- Choose a look in Settings, under Appearance. A button at the top of every screen switches between light and dark, or the app can match Windows. The original design is still there.
- Progress is shown as a ring, on and off settings are switches, and sliders have round knobs.
- A logo with light lettering gets a dark plate in light mode, so it stays readable.
- The window frame follows the look you choose.

## 1.17.0

- **Storyboard**: a new step between Shot list and Images. ChatGPT sketches every panel in rough pencil, four to a sheet, and the app numbers and names each frame. Approve a frame or say what to change. Up to four changed frames are redrawn together for one picture, and the other frames never move.
- Claude checks the whole storyboard for staging, left and right, repeated angles and room for captions, and suggests an exact change for each problem.
- The finished panel follows its approved frame for camera, layout, body position and light. The numbered sheets are saved beside the episode's notes. You can skip the step.
- **Poses matched for you**: before sketching, Claude attaches poses from your catalog to the shots that need them.
- **Claude checks each new drawing before you see it** and has real mistakes corrected, twice at most. Anything still wrong is shown with the drawing. You can turn this off on the Images page.
- **Make all panels** can run overnight. One failed panel no longer stops the rest, and it is tried again at the end. The app keeps the computer awake while it works or waits for a limit to reset.
- **Production record** on the Images page: pictures, corrections, your changes and drawing time for each panel, and about how much of your weekly limits the episode used.

## 1.16.0

- **Find a pose** on every panel and reference image. Claude reads the shot, searches Wikimedia Commons and Openverse for free photos, and shows its best matches with a reason for each. Mirror one if it shows the wrong hand or side.
- **Poses**: a new page with your catalog of established poses, sorted by category and searchable. Each has a picture, what it shows, its source and where it was used. It is saved in the vault as one note, Pose Catalog, with the pictures beside it.
- Poses can also come from your own approved art or from this computer.
- ChatGPT is told to use a pose for the body position only. After the drawing it was chosen for, it is left out, so the art style can't drift toward a photo.
- Only plain search words are sent to the photo libraries. Character names are taken out first.

## 1.15.0

- **Already exists** on every new reference image. Tick it and nothing is drawn. Choose one or more pictures from your finished panels or your vault, or add one from your computer.
- When Claude suggests a new reference, it also names existing art that already shows it, and those pictures come first when you choose.
- Claude now reads the last two episodes' plans before suggesting references, so it no longer asks about details that are already decided.
- Claude compares every reference request with your approved art and earlier plans before you see it, corrects what differs, and says when existing art is already enough. **Check these against my approved art** does the same for requests you already have.
- **Second position** for actions that repeat, such as CPR. ChatGPT draws the same moment again with only the action moved, Claude checks the pair, and you see them swap back and forth before approving. Both drawings go in the hand-off folder. Claude suggests it when a panel needs one.
- **Where We Are**: one page in App Backup that shows each unfinished episode's stage and what is waiting for you, so any Claude chat can pick up from it.
- Fixed: the list of existing references could be out of date if a picture was added to the vault while the page was open.
- Claude Instructions for new projects now start with checking the vault for updates before making any suggestion.

## 1.14.0

- Episodes that carry one of your suggestions are highlighted in the series plan, with a short note saying what you suggested. The note is saved with the plan in your vault and shown when you start the episode.
- Buttons at the top of the arc jump to each of them.
- **Mark my suggestions** finds them in a plan you already have, including an approved one.
- Corrections and scripts now keep what you asked for in place.

## 1.13.0

- Claude now suggests a fix for every problem it finds. ChatGPT uses the suggestion or solves it its own way, and Claude checks again, for up to three rounds. This covers series plans, scripts, characters, master plans and new series.
- You can open a list of what Claude flagged, what it suggested and what ChatGPT did.
- Anything they can't settle has one button that sends it back to them.
- Fixed: a decision ChatGPT had made was put back after every correction, so problems with it could never be solved.

## 1.12.0

- Finished characters open as a book: their portrait, everything in their note and full file, and each art sheet beside the chapter it belongs to. The words come straight from the vault and nothing is rewritten.
- Character panels: ChatGPT draws the portrait, turnaround, expressions, wardrobe, belongings and identifiers for a character. The portrait comes first, and the rest are drawn to match it. Approved panels are saved in the character's own folder, their gallery note and the cast index.
- The app shows which panels an existing character is still missing.
- Finished characters are listed near the top, each with their picture.

## 1.11.0

- New Characters tab. ChatGPT builds a character with you through nine short rounds of multiple-choice questions, and recommends an answer to each with its reason. Choose one, several or all of the options, or write your own.
- Hand the rest over at any point: ChatGPT keeps your choices, answers what is left and writes the character file.
- Claude checks each file against the story notes, the timeline and the other characters.
- Approved characters are saved to the vault in the same format as the existing ones, and the cast index is updated. Characters the index mentions but who have no file yet are listed, ready to build.
- Scripts and shot lists now read the notes of every character they name.

## 1.10.0

- ChatGPT has full creative freedom when it plans and writes. It makes the story decisions itself, within the story facts, finished episodes and the timeline, and shows what it chose and why. You can change any of them, or turn this off on the Series plan tab to be asked instead.
- No blank or unscripted episodes. The app checks every entry, asks ChatGPT again for any that are empty or only a placeholder, and won't approve an arc that still has one.

## 1.9.0

- Let ChatGPT choose: hand a story decision back to ChatGPT, one at a time or all at once. It decides from the continuity so far and the plan for the whole series, gives its reason, and adjusts other episodes if they need to fit. Claude then checks the result. You can overrule any choice.
- The same button is there when you start an episode that still has an open decision.
- Decisions that need you stand out in amber, with a button that takes you to the next one.
- Every episode in a plan has its own box.
- Let ChatGPT fix these: hands back the problems Claude found.
- The reason behind each of ChatGPT's choices is saved in the plan note.

## 1.8.0

- Settings shows what is left of your Claude plan, with a bar and reset time for each limit, like ChatGPT. Checking doesn't send a message.
- It also warns you if extra usage is turned on in your Claude account.

## 1.7.0

- Series plan shows how far along the whole series is, and every step while an arc is being planned: what is happening now, the time spent, and how long that step took last time.
- A draft plan is saved as soon as it is written. If a later step stops, the reason stays on screen and Finish the check picks up where it left off.
- Episodes from an approved arc appear in the Episodes list as to-do items, with the next one marked.
- One click on a planned episode starts it. The season, number, title and story come from the plan, and the script is written right away. It only stops to ask a story decision the plan left to you.
- Small slips in the form of Claude's answers no longer stop the work.
- Arcs without episode entries now say "Arc planned, episodes not written yet".

## 1.6.1

- Window panels: a long corridor's small back wall is now used as measured, so the perspective is right. A hairline between the back wall and the side walls is gone.

## 1.6.0

- New for four-layer panels: Looking through a window. ChatGPT draws the room, what's inside it, the window and its wall, and anything closest to us. As the camera passes, the room turns in real perspective and more of it comes into view.
- It also works for doorways, windshields and looking out from inside. New shot lists mark these shots.
- Cleaner cut-outs. Broken glass stays see-through, and loose hair and soft edges keep their shape.
- The hand-off folder gives the measurements and method for each window panel.

## 1.5.0

- Four-layer panels now move with the ground. The road gets nearer toward the bottom of the picture, and anything standing on it moves exactly as much as the spot it touches, so nothing slides.
- Four layers are meant for outdoor shots with moving sky or water. The shot list marks those shots, and the panel says when four layers suit it. The usual layers stay the standard everywhere else.
- Every hand-off folder explains the approved camera method, and includes the Parallax Method folder from the vault if there is one.

## 1.4.0

- New, for one panel at a time: use up to four separate layers. ChatGPT draws the far background, the middle, the main subject and a front object as their own pictures, so they can slide past each other for real depth.
- The app cuts each layer out, lines it up with the finished art and checks that the stack matches it. A layer that isn't usable is drawn again.
- You see the layers moving before you approve them, and can redo one layer on its own.
- The hand-off folder includes every layer and tells Claude to only slide and scale them, never bend them.
- Each extra layer is one more ChatGPT picture, so a four-layer panel takes longer and uses more of your ChatGPT limit.

## 1.3.0

- The video builder is gone. Its motion and sound weren't good enough, so a Claude chat makes the final video again, from the hand-off folder.
- The app is back to its main job: script, references, panels, layers, briefs, voices and the hand-off.
- Faster reviews, lessons from each fix, the whole-episode check and the posting kit all stay.

## 1.2.0

- The app now builds the finished video. The new Video stage plans the camera, effects, captions, sound and cuts with Claude, draws them on your graphics card, and checks still frames before you watch.
- Automatic cut-outs from the background picture, with a brush to touch up any edge.
- Captions in the approved hand-drawn style, timed to the recording you picked.
- A library of 27 effects and transitions and 26 sounds. Create new ones in the app. Approved ones are saved in the vault for every later episode and project.
- Ask Claude for a change in plain words, or adjust any panel with sliders.
- Approving the video makes the MP4 with its cover and files it in Finalized.

## 1.1.0

- Faster reviews: approving a panel opens the next one waiting. A approves, F starts a fix, and the arrow keys move between panels.
- Lessons from each fix: when you approve a panel you corrected, Claude drafts a short lesson for you to save or skip. The next panel follows it right away.
- Whole-episode check: once every panel is approved, Claude compares all the art together before any layers are made.
- Posting kit: finalizing an episode also writes a YouTube title and description and a TikTok caption, saved with the episode notes.

## 1.0.0

- Inkwell Studio is now a Windows app with its own installer, uninstaller and window.
- Progress bars: one for the episode, with a segment for each panel, and one for the season, with a segment for each episode.
- Updates download by themselves. The app saves everything, restarts and opens again when you say so.
- New design throughout: side bar, title bar, episode progress line, and notes shown as formatted pages.
- Your existing projects and settings carry over.
