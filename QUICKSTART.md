# Quick Start

If verification lasts 60 seconds, choose **Continue waiting** to keep the same background check running. You can navigate and edit settings while it verifies components. Use **Reconnect to system check** if contact is interrupted, and review **Component timings** to identify the slow step. Valid MKV audio does not need replacing just because duration metadata is missing; the app verifies samples with a short decode. See [troubleshooting](TROUBLESHOOTING.md).

Expletive Deleted has two ways to work:

- **Desktop application (recommended):** start Electron only. It starts the private Python processing bridge automatically and stops it when the app closes; use its setup screen to review, approve, install, and verify required components.
- **Backend and command line (advanced):** use the Python commands for development, automation, diagnostics, or a headless workflow.

Normal users should follow the desktop application workflow. Do not start `backend_app.py` or `scripts/desktop_bridge.py` in a second terminal when using the desktop app.

Before changing settings, finish or cancel active jobs and downloads. Closing the app cancels ongoing work and can take up to 15 seconds while cleanup finishes. Interrupted processing does not publish a new finished copy; reopen the app to retry from the retained original.

Queue **Play** opens a verified censored copy from the configured output folder and requires FFprobe. Use Explorer for files moved elsewhere. Dictionary **Import** and **Export** open native file pickers; replacing an existing JSON backup requires confirmation. Cancelling the picker leaves files unchanged.

Opening the app again brings the existing window forward. Dictionary changes are saved together, and an interrupted update is recovered on the next read. If a dictionary error persists, follow the recovery guidance in [Troubleshooting](TROUBLESHOOTING.md#dictionary-is-busy-or-needs-recovery).

## Installed Windows application (recommended)

1. Run `Expletive-Deleted-Setup-<version>-x64.exe` and choose the installation directory.
2. Start **Expletive Deleted** from the Start menu or desktop shortcut.
3. Follow the in-app walkthrough to review and approve any missing processing packages, media tools, YouTube tools, and the speech model.
4. Choose initial settings and optionally try a first file after required components verify successfully.

The installer contains the application and its private Python bridge, but does not silently retrieve Python packages, the external `ffmpeg.exe`/`ffprobe.exe` processing runtime, yt-dlp, Deno, or Whisper models. Electron's required Chromium codec `ffmpeg.dll` is part of the desktop framework, cannot process jobs, and does not count as an installed FFmpeg dependency. Uninstalling the application does not delete settings, downloaded runtime components, models, or user media beneath `%LOCALAPPDATA%\ExpletiveDeleted` and `%USERPROFILE%\Documents\Expletive Deleted`.

## Desktop source build (developers)

The desktop source build requires Node.js 22.12 or later. Confirm it before installing frontend packages:

```powershell
node --version
```

For a source checkout, create the local Python environment once from the repository root:

```powershell
python setup.py
```

Then start the desktop application:

```powershell
cd frontend
npm install
npm run dev
```

`npm run dev` opens the native Electron window and launches the local Python bridge as its child process. Vite is only used to build and hot-reload the Electron renderer; this is not a browser-hosted application. You start one command, not two.

### Complete first-run setup in the app

The walkthrough has six sections: Welcome, Get ready, Your settings, Add a file, Process safely, and Finish. Each section is implemented under `frontend/src/features/onboarding/` so developers can change and test it without editing the rest of the walkthrough. The app saves progress when you choose **Save & Continue**, so an unfinished first run resumes at the last saved section. Reopening a completed walkthrough starts at Welcome and leaves its completed status intact until you finish again.

Each save preserves components verified during the walkthrough and preferences changed elsewhere. If the same field changed, choose **Keep current** or **Use my edit**, then **Apply choices**. **Cancel** leaves your edits and current step intact. **Back** moves to the previous section without saving; only a successful save advances saved progress.

If the private local processing service cannot start in an installed build, the Electron window explains that the application needs repair. A source checkout may still direct a developer to install Python. No media is uploaded or changed while the service is unavailable.

The first launch checks the local system for:

- FFmpeg and FFprobe
- Python speech-recognition dependencies
- Whisper `large-v3`

In a packaged build, the setup checklist verifies the private Python bridge and guides the user through Python speech-recognition packages, FFmpeg/FFprobe, yt-dlp, Deno, and the Whisper model. The review shows each third-party source, version, license, local destination, and download size before grouped approval. Canceling the disclosure does not start retrieval. After an approved operation, the backend verifies each component and refreshes readiness status.

Approved FFmpeg binaries and Whisper models are stored beneath `%LOCALAPPDATA%\ExpletiveDeleted\`, outside the application package and user-media folders. The app does not modify the global Windows `PATH`. Runtime locations remain inspectable and changeable under **Settings → Runtime components**.

Whisper `large-v3` is required for reliable word-level censor timing. Smaller models are not supported for this workflow.

### Process media

1. In **Your settings** during first-run setup, or later in **Settings**, confirm the working folders and processing preferences. **Automatically create a censored copy after transcription** queues a censored copy after every newly verified transcript; leave it off to review the transcript first. **Automatically process YouTube downloads** sends a completed YouTube import through Ready, transcription, and the censored-copy queue. Both are off by default and saving either choice never starts files already in Ready. The default input folder is `%USERPROFILE%\Documents\Expletive Deleted\Ready`.
2. Add supported audio or video files to the configured Ready/Input folder, drag them into Queue, or use **Download from YouTube** for an individual video you are authorized to download. YouTube import becomes available after yt-dlp and Deno setup is verified.
   If YouTube requires sign-in or verification, the app shows a browser-session dialog. Choose the visible browser session only when you are ready to retry. **Open YouTube** is optional, opens no browser until you press it, and does not retry the download. Your password is never requested or handled by Expletive Deleted; yt-dlp reads the selected browser's local cookies.
3. Return to **Queue** and choose an action for one file:
   - **Transcribe only** creates and verifies a transcript without creating media output.
   - **Retranscribe** explicitly creates a fresh transcript while retaining any finished output, legacy transcript, and previous transcript history.
   - **Archive** moves an original with a verified transcript or output to Processed when that file has no queued or active job. Other files can continue processing or waiting in the queue.
4. To process selected files, check Ready rows and choose **Queue transcript only**. In the **Transcribed** view, check verified transcript rows and choose **Queue censor**. Valid files remain queued if another selected file is rejected.
5. Use the status filters and sort control to inspect Ready, Queued, Active, Transcribed, or Finished files. The active row can be cancelled from its Actions group; waiting rows show their queue position and can be removed independently.
6. Review discovered potential profanity and update the local censor or ignore policy in the app when appropriate.

Downloads, copies, transcription, and censoring use separate queue states. Transcription and censoring share the media-processing resources, so only one of those heavy jobs runs at a time; the other remains Queued until resources are available. You can add files to Ready while another job is active; imported files are not queued automatically. Completed output is written to Finished/Output. Transcripts are reusable, and originals remain in Ready/Input unless explicitly archived.

Desktop transcription uses up to four consecutive audio chunks at a time, each at most 30 seconds, covering the whole file without speech-only filtering. Singing is no longer discarded by that filter, but recognition can still miss words, invent words, or mistime them, especially around silence and chunk boundaries. Review the transcript and listen to the finished copy before sharing. Model loading and audio preparation are shown without a percentage; long files can take several minutes to prepare, and transcription progress updates may be far apart. Cancellation can stop inference, but other processing steps may delay it. Existing verified transcripts are reused unless you choose **Retranscribe**, including older speech-filtered transcripts.

Transcoding never begins from an in-memory transcription alone. The app must validate and persist the transcript, then re-open and verify the saved artifact. A valid transcript containing no words is accepted for media with no speech. If transcription or transcript persistence fails, no censored output is created and the source remains intact.

Before processing, **Checking source contents** reads the selected original and computes its SHA-256. This does not run transcription. Startup and Queue refreshes do not hash media. A source mismatch stops the job for review. **Needs review** identifies existing artifacts without usable identity metadata; leave them in place for manual mapping, or deliberately choose **Retranscribe** to create a fresh transcript. There is no automatic legacy migration. Keep each new finished copy's `.provenance.json` companion file for verified playback.

## Backend and command line (advanced)

Use this workflow only when developing, automating, diagnosing a machine, or operating without the desktop UI.

### Create the local Python environment

From the repository root:

```powershell
python setup.py
```

This creates `.venv`, installs the Python requirements, persists validated settings, and creates the working directories. It also checks the managed development runtime and prints the exact reviewed install plan for any missing FFmpeg, yt-dlp, or Deno components before anything downloads. It does not silently download the Whisper model.

### Inspect or install backend dependencies

```powershell
.\.venv\Scripts\python.exe manage_dependencies.py status
.\.venv\Scripts\python.exe manage_dependencies.py plan --component ffmpeg
.\.venv\Scripts\python.exe manage_dependencies.py plan --component whisper_model
.\.venv\Scripts\python.exe manage_dependencies.py plan --component ytdlp
```

Review the exact plan first. To perform an approved installation, replace `PLAN_ID` with the ID returned by `plan`:

```powershell
.\.venv\Scripts\python.exe manage_dependencies.py install --component ffmpeg --approve PLAN_ID
.\.venv\Scripts\python.exe manage_dependencies.py install --component ytdlp --component js_runtime --approve PLAN_ID
.\.venv\Scripts\python.exe manage_dependencies.py install --component whisper_model --approve PLAN_ID
```

The FFmpeg plan installs the pinned cross-platform `static-ffmpeg` runtime manager, then downloads its matching `ffmpeg` and `ffprobe` binaries only after approval. The yt-dlp and Deno plans use the same explicit approval flow and store their managed binaries beneath `%LOCALAPPDATA%\ExpletiveDeleted\dependencies\` (or the stable explicit `CENSOR_RUNTIME_ASSETS_DIR` override when configured) instead of a Microsoft Store virtualized path. They do not require WinGet or modify the system `PATH`.

### Diagnose and run backend jobs

```powershell
.\.venv\Scripts\python.exe diagnostics.py
.\.venv\Scripts\python.exe backend_app.py capabilities
.\.venv\Scripts\python.exe backend_app.py library
```

Run one file through the application service:

```powershell
.\.venv\Scripts\python.exe backend_app.py process "$env:USERPROFILE\Documents\Expletive Deleted\Ready\Movie.mkv" --mode report_only
.\.venv\Scripts\python.exe backend_app.py process "$env:USERPROFILE\Documents\Expletive Deleted\Ready\Movie.mkv" --mode censor
```

For compatibility batch processing:

```powershell
.\.venv\Scripts\python.exe batch_process.py --list
.\.venv\Scripts\python.exe batch_process.py
```

Use the settings CLI only for automation or diagnostics:

```powershell
.\.venv\Scripts\python.exe manage_settings.py show
.\.venv\Scripts\python.exe manage_settings.py set-directories --input 'D:\Media\Ready' --create
.\.venv\Scripts\python.exe -m unittest discover -s tests
```

To run the full Windows validation flow from the repository root:

```powershell
.\scripts\run_all_tests.ps1
```

Use `-SkipPackaged` to omit the Electron package build and packaged smoke test when iterating on backend or renderer code.

Advanced single-file CLI processing requires `--overwrite` to replace existing output. For an offline publication check using already installed FFmpeg/FFprobe, run `python -m scripts.qualify_media_publication` with the repository Python environment. It generates only temporary synthetic media and downloads nothing.

## If setup asks you to review settings

Choose **Keep current** to retain the saved path or **Use verified** to select the component that setup verified. FFmpeg and FFprobe are selected together. Completed downloads stay on your computer, and applying the choice does not download or install again. If another change occurs, review the refreshed values. Wait for active media jobs or downloads to finish before applying settings. Cancel keeps the choice pending; reopen it from the status button at the top of the app.

### If setup loses contact

The app shows **Reconnecting to setup** for up to 30 seconds and resumes from actual progress when contact returns. If recovery appears, the installation outcome is unknown. **Retry connection** checks progress without starting installation again. **Restart app** may stop unfinished work; completed downloads are retained. After restarting, check components and review a fresh plan before approving any remaining setup.
