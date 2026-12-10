import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createQueryClient } from './query-client'
import { desktopClient } from './services/desktop-client'
import { applySettingChanges } from './features/settings/settings-transactions'
import type { Settings } from './types/domain'
import { defaultSettings, emptyDictionary, emptyDictionaryPage, readyCapabilities } from './test/fixtures'

function cloneSettings(settings: Settings): Settings {
  return structuredClone(settings)
}

function renderApp(route = '/') {
  const queryClient = createQueryClient()
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}

describe('desktop application renderer', () => {
  let persisted: Settings

  beforeEach(() => {
    persisted = cloneSettings(defaultSettings)
    vi.spyOn(desktopClient, 'getSettings').mockImplementation(async () => ({ settings: cloneSettings(persisted), revision: JSON.stringify(persisted) }))
    vi.spyOn(desktopClient, 'getAppInfo').mockResolvedValue({ version: '1.4.1', isPackaged: false })
    vi.spyOn(desktopClient, 'checkForUpdates').mockResolvedValue({
      currentVersion: '1.4.1',
      latestVersion: '1.4.1',
      updateAvailable: false,
      releaseUrl: 'https://github.com/Nerotas/expletive-deleted/releases/tag/v1.4.1',
    })
    vi.spyOn(desktopClient, 'updateSettings').mockImplementation(async (settings) => {
      persisted = cloneSettings(settings)
      return { status: 'saved', snapshot: { settings: cloneSettings(persisted), revision: JSON.stringify(persisted) }, conflicts: [] }
    })
    vi.spyOn(desktopClient, 'patchSettings').mockImplementation(async (_revision, changes) => {
      persisted = applySettingChanges(persisted, changes)
      return { status: 'saved', snapshot: { settings: cloneSettings(persisted), revision: JSON.stringify(persisted) }, conflicts: [] }
    })
    vi.spyOn(desktopClient, 'getCapabilities').mockResolvedValue(readyCapabilities)
    vi.spyOn(desktopClient, 'getDictionaryInfo').mockResolvedValue(emptyDictionary)
    vi.spyOn(desktopClient, 'getDictionaryExclusions').mockResolvedValue(emptyDictionaryPage)
    vi.spyOn(desktopClient, 'getCensoredWords').mockResolvedValue({
      ...emptyDictionaryPage,
      target: 'censor',
    })
    vi.spyOn(desktopClient, 'getDiscoveredWords').mockResolvedValue({ words: [] })
    vi.spyOn(desktopClient, 'listLibrary').mockResolvedValue([])
    vi.spyOn(desktopClient, 'listArchive').mockResolvedValue([])
    vi.spyOn(desktopClient, 'listJobs').mockResolvedValue([])
    vi.spyOn(desktopClient, 'listJobEvents').mockResolvedValue([])
    vi.spyOn(desktopClient, 'listDownloads').mockResolvedValue([])
    vi.spyOn(desktopClient, 'listDownloadEvents').mockResolvedValue([])
    vi.spyOn(desktopClient, 'submitYoutubeDownload').mockImplementation(async (url) => ({
      id: 'youtube-job', source: url, source_type: 'youtube', url, video_id: 'dQw4w9WgXcQ', mode: 'copy', status: 'queued', progress_percent: null, error: null,
    }))
    vi.spyOn(desktopClient, 'cancelDownload').mockImplementation(async (jobId) => ({
      id: jobId, source: '', source_type: 'youtube', mode: 'copy', status: 'cancelled', progress_percent: null, error: null,
    }))
    vi.spyOn(desktopClient, 'submitJob').mockImplementation(async (source, mode) => ({
      id: 'submitted-job', source, mode, status: 'queued', progress_percent: 0, error: null,
    }))
    vi.spyOn(desktopClient, 'submitJobs').mockResolvedValue([])
    vi.spyOn(desktopClient, 'cancelJob').mockImplementation(async (jobId) => ({
      id: jobId, source: 'C:\\Media\\Ready\\movie.mkv', mode: 'censor', status: 'cancelled', progress_percent: 0, error: null,
    }))
    vi.spyOn(desktopClient, 'archiveSource').mockResolvedValue({})
    vi.spyOn(desktopClient, 'importSources').mockResolvedValue([])
    vi.spyOn(desktopClient, 'restoreArchiveSource').mockResolvedValue({})
    vi.spyOn(desktopClient, 'selectDirectory').mockResolvedValue(undefined)
    vi.spyOn(desktopClient, 'selectFile').mockResolvedValue(undefined)
    vi.spyOn(desktopClient, 'planDependencies').mockResolvedValue({
      plan_id: 'approved-plan',
      actions: [],
    })
    vi.spyOn(desktopClient, 'installDependencies').mockResolvedValue({
      install_id: 'install-job',
      status: 'completed',
      action_id: null,
      action_index: null,
      action_count: null,
      phase: 'completed',
      message: 'Installation complete and verified',
      completed_bytes: null,
      total_bytes: null,
      started_at: new Date().toISOString(),
      error: null,
    })
    vi.spyOn(desktopClient, 'updateDictionary').mockResolvedValue(emptyDictionary)
    vi.spyOn(desktopClient, 'restoreDictionaryDefaults').mockResolvedValue(emptyDictionary)
    vi.spyOn(desktopClient, 'importDictionary').mockResolvedValue({ canceled: false, result: emptyDictionary })
    vi.spyOn(desktopClient, 'exportDictionary').mockResolvedValue({ canceled: false, path: 'C:\\backup\\dictionary.json' })
    vi.spyOn(desktopClient, 'getReview').mockResolvedValue({ source: '', candidates: [], censored: [] })
    vi.spyOn(desktopClient, 'openExternal').mockResolvedValue()
    vi.spyOn(desktopClient, 'getDroppedFilePath').mockReturnValue('C:\\Source\\movie.mp4')
    localStorage.clear()
  })

  it('shows a system check in progress before reporting readiness', async () => {
    let completeCheck: ((value: typeof readyCapabilities) => void) | undefined
    vi.mocked(desktopClient.getCapabilities).mockImplementationOnce(
      () => new Promise((resolve) => { completeCheck = resolve }),
    )
    renderApp('/')

    expect(screen.getByText('Checking system')).toBeInTheDocument()
    expect(screen.queryByText('Setup required')).not.toBeInTheDocument()

    await act(async () => completeCheck?.(readyCapabilities))
    expect(await screen.findByText('Local processing ready')).toBeInTheDocument()
  })

  it('refreshes readiness once per failed processing job without reloading settings', async () => {
    const { queryClient } = renderApp('/')
    expect(await screen.findByText('Local processing ready')).toBeInTheDocument()
    await waitFor(() => expect(desktopClient.getSettings).toHaveBeenCalled())
    const settingsReads = vi.mocked(desktopClient.getSettings).mock.calls.length
    const initialChecks = vi.mocked(desktopClient.getCapabilities).mock.calls.length
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities,
      ready: false,
      processing_ready: false,
      speech_model: 'missing',
      whisper_model_ready: false,
    })
    const failedJob = {
      id: 'failed-model-job', source: 'C:/Media/movie.mkv', mode: 'report_only' as const,
      status: 'failed' as const, progress_percent: null,
      error: { code: 'processing_failed', message: 'Media processing failed', detail: 'Model missing', retryable: true, diagnostic: null },
    }
    vi.mocked(desktopClient.listJobs).mockResolvedValue([failedJob])
    await act(async () => { await queryClient.refetchQueries({ queryKey: ['queue'] }) })
    expect(await screen.findByText('Download speech model')).toBeInTheDocument()
    expect(desktopClient.getCapabilities).toHaveBeenCalledTimes(initialChecks + 1)

    // Repeated queue polls must neither recheck the same failure nor overwrite drafts.
    await act(async () => { await queryClient.refetchQueries({ queryKey: ['queue'] }) })
    expect(desktopClient.getCapabilities).toHaveBeenCalledTimes(initialChecks + 1)
    expect(desktopClient.getSettings).toHaveBeenCalledTimes(settingsReads)

    vi.mocked(desktopClient.listJobs).mockResolvedValue([failedJob, { ...failedJob, id: 'retry-model-job' }])
    await act(async () => { await queryClient.refetchQueries({ queryKey: ['queue'] }) })
    await waitFor(() => expect(desktopClient.getCapabilities).toHaveBeenCalledTimes(initialChecks + 2))
  })

  it('identifies a missing bundled speech model in the header and setup band', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValueOnce({
      ...readyCapabilities,
      ready: false,
      processing_ready: false,
      app_runtime: 'ready',
      app_runtime_source: 'bundled',
      app_runtime_detail: 'Application components are verified.',
      speech_model: 'missing',
      whisper_model_ready: false,
    })
    renderApp('/')

    expect(await screen.findByText('Download speech model')).toBeInTheDocument()
    expect(screen.getByText('Local processing status')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download large-v3 model' })).toBeInTheDocument()
  })

  it('offers approved processing setup when private Python is bundled', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValueOnce({
      ...readyCapabilities,
      ready: false,
      processing_ready: false,
      app_runtime: 'ready',
      app_runtime_source: 'bundled',
      whisper: false,
      ffmpeg: false,
      ffprobe: false,
      speech_model: 'missing',
      whisper_model_ready: false,
    })
    renderApp('/')

    expect(await screen.findByText('Setup required')).toBeInTheDocument()
    expect(screen.getByText(/Private Python is included/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review install' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review setup' })).toBeInTheDocument()
  })

  it('explains that app repair is needed before queue processing', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValueOnce({
      ...readyCapabilities,
      ready: false,
      processing_ready: false,
      app_runtime: 'invalid',
      app_runtime_source: 'bundled',
      speech_model: 'ready',
    })
    vi.mocked(desktopClient.listLibrary).mockResolvedValueOnce([{
      source: 'C:\\Media\\Ready\\movie.mp4', status: 'ready', date_added: '', transcript: null, output: null, duration_seconds: null,
    }])
    renderApp('/')

    const transcribe = await screen.findByRole('button', { name: 'Transcribe only' })
    expect(transcribe).toBeDisabled()
    expect(transcribe).toHaveAttribute('title', 'Repair Expletive Deleted before processing files')
    expect(await screen.findByText('App repair needed')).toBeInTheDocument()
  })

  it('reopens onboarding from Settings without resetting saved preferences', async () => {
    const user = userEvent.setup()
    renderApp('/settings')

    await user.click(await screen.findByRole('button', { name: 'Redo onboarding' }))

    expect(await screen.findByRole('heading', { name: 'Welcome to Expletive Deleted' })).toBeInTheDocument()
    expect(desktopClient.updateSettings).not.toHaveBeenCalled()
  })

  it('offers setup for missing YouTube tools without automatically downloading or blocking local processing', async () => {
    const user = userEvent.setup()
    persisted.onboarding = { completed: false, last_step: 'components' }
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities,
      processing_ready: true,
      ytdlp: false,
      ytdlp_path: 'C:\\AppData\\runtime\\dependencies\\yt-dlp\\yt-dlp.exe',
      ytdlp_detail: 'yt-dlp was not found. Set up YouTube tools or locate an existing installation.',
      js_runtime: false,
      js_runtime_detail: 'A JavaScript runtime was not found',
    })
    renderApp('/onboarding')

    expect(await screen.findByText('Local processing ready')).toBeInTheDocument()
    const toolsRow = screen.getByText('YouTube tools').closest('article')!
    expect(within(toolsRow).getByText(/Set up YouTube tools or locate an existing installation/)).toBeInTheDocument()
    expect(within(toolsRow).getByText('Needs attention')).toBeInTheDocument()
    expect(screen.queryByText(/WinError/)).not.toBeInTheDocument()
    expect(desktopClient.planDependencies).not.toHaveBeenCalled()
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()

    await user.click(within(toolsRow).getByRole('button', { name: 'Locate existing' }))
    expect(desktopClient.selectFile).toHaveBeenCalledWith('C:\\AppData\\runtime\\dependencies\\yt-dlp\\yt-dlp.exe')
    await user.click(screen.getByRole('button', { name: 'Set up missing components' }))
    expect(desktopClient.planDependencies).toHaveBeenCalledWith(['ytdlp', 'js_runtime'])
    const consent = await screen.findByRole('dialog', { name: 'Retrieve required components?' })
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()
    await user.click(within(consent).getByRole('button', { name: 'Cancel' }))
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()
  })

  it('shows the application version reported by Electron', async () => {
    renderApp('/settings')

    expect(await screen.findByText('Expletive Deleted 1.4.1')).toBeInTheDocument()
    expect(screen.getByText(/Development build.*local processing.*Windows/i)).toBeInTheDocument()
    expect(desktopClient.checkForUpdates).not.toHaveBeenCalled()
  })

  it('offers a newer packaged release and opens its installer after user action', async () => {
    vi.mocked(desktopClient.getAppInfo).mockResolvedValue({ version: '1.4.2', isPackaged: true })
    vi.mocked(desktopClient.checkForUpdates).mockResolvedValue({
      currentVersion: '1.4.2',
      latestVersion: '1.4.3',
      updateAvailable: true,
      releaseUrl: 'https://github.com/Nerotas/expletive-deleted/releases/tag/v1.4.3',
      downloadUrl: 'https://github.com/Nerotas/expletive-deleted/releases/download/v1.4.3/Expletive-Deleted-Setup-1.4.3-x64.exe',
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByText('Version 1.4.3 is available.')).toBeInTheDocument()
    expect(desktopClient.checkForUpdates).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Download update' }))
    expect(desktopClient.openExternal).toHaveBeenCalledWith(
      'https://github.com/Nerotas/expletive-deleted/releases/download/v1.4.3/Expletive-Deleted-Setup-1.4.3-x64.exe',
    )
  })

  it('opens onboarding for fresh settings and shows the missing development runtime instead of a blank step', async () => {
    persisted.onboarding.completed = false
    persisted.onboarding.last_step = 'welcome'
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities,
      ready: false,
      processing_ready: false,
      app_runtime: 'missing',
      app_runtime_source: 'development',
      app_runtime_detail: 'Development processing components are unavailable. Could not verify: yt-dlp.',
      ffmpeg: false,
      ffprobe: false,
      ytdlp: false,
      ytdlp_detail: 'yt-dlp was not found',
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Welcome to Expletive Deleted' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Continue/ }))

    expect(await screen.findByRole('heading', { name: 'Prepare this computer' })).toBeInTheDocument()
    expect(screen.getByText('FFmpeg and FFprobe')).toBeInTheDocument()
    expect(screen.getByText('YouTube tools')).toBeInTheDocument()
    expect(screen.getByText('yt-dlp was not found')).toBeInTheDocument()
    expect(screen.getByText('Whisper large-v3 model')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeEnabled()
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()
  })

  it('requires the supported large-v3 model even when aggregate capabilities are ready', async () => {
    persisted.onboarding.completed = false
    persisted.onboarding.last_step = 'welcome'
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities,
      whisper_model: 'medium',
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: /Continue/ }))
    expect(await screen.findByText('Whisper large-v3 model')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeEnabled()
  })

  it('finishes a reopened walkthrough through the complete atomic settings update', async () => {
    const user = userEvent.setup()
    renderApp('/onboarding')

    await user.click(await screen.findByRole('button', { name: /Continue/ }))
    await user.click(screen.getByRole('button', { name: /Continue/ }))
    expect(await screen.findByRole('heading', { name: 'Choose your settings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Keep my current dictionary/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Use default censored words/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Import a dictionary/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Karaoke' }))
    await user.click(screen.getByRole('checkbox', { name: /Automatically create a censored copy after transcription/ }))
    await user.click(screen.getByRole('checkbox', { name: /Automatically process YouTube downloads/ }))
    await user.click(screen.getByRole('button', { name: /Continue/ }))
    expect(await screen.findByRole('heading', { name: 'Add a first file' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Continue/ }))
    expect(await screen.findByRole('heading', { name: 'Process safely' })).toBeInTheDocument()
    expect(screen.getByText(/selected automatic workflow queues this after verified transcription/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Continue/ }))
    await user.click(await screen.findByRole('button', { name: 'Finish setup' }))

    await waitFor(() => expect(persisted).toEqual(expect.objectContaining({
      onboarding: { completed: true, last_step: 'finish' },
      censoring: expect.objectContaining({ stereo_method: 'karaoke' }),
      processing: expect.objectContaining({ auto_censor_after_transcription: true, auto_transcode_youtube_downloads: true }),
    })))
    expect(await screen.findByText('Drop media here to add it')).toBeInTheDocument()
  })

  it('resumes an unfinished walkthrough from its saved settings section', async () => {
    persisted.onboarding = { completed: false, last_step: 'settings' }
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Choose your settings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Save & Continue/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /^Keep my current dictionary/ }))
    await user.click(screen.getByRole('button', { name: /Save & Continue/ }))
    await waitFor(() => expect(persisted.onboarding).toEqual({ completed: false, last_step: 'add-media' }))
  })

  it('copies a chosen first file only after confirmation and can start its transcript', async () => {
    persisted.onboarding = { completed: false, last_step: 'add-media' }
    vi.mocked(desktopClient.importSources).mockResolvedValue([{
      source: 'C:\\Source\\movie.mp4',
      destination: 'C:\\Media\\Ready\\movie.mp4',
      status: 'added',
    }])
    const user = userEvent.setup()
    const { container } = renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Add a first file' })).toBeInTheDocument()
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
    await user.upload(fileInput, new File(['media'], 'movie.mp4', { type: 'video/mp4' }))
    await user.click(screen.getByRole('button', { name: 'Copy to Ready' }))
    await waitFor(() => expect(desktopClient.importSources).toHaveBeenCalledWith([
      'C:\\Source\\movie.mp4',
    ]))
    expect(await screen.findByText(/File added to Ready/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Save & Continue/ }))
    await user.click(await screen.findByRole('button', { name: 'Create transcript' }))
    await waitFor(() => expect(desktopClient.submitJob).toHaveBeenCalledWith(
      'C:\\Media\\Ready\\movie.mp4',
      'report_only',
    ))
  })

  it('shows app-repair guidance when the local processing service cannot load settings', async () => {
    vi.mocked(desktopClient.getSettings).mockRejectedValueOnce(new Error('Python was not found'))
    renderApp('/onboarding')

    expect(await screen.findByRole('heading', { name: 'Repair Expletive Deleted' })).toBeInTheDocument()
    expect(screen.getAllByText('Python was not found')).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Get Python' })).not.toBeInTheDocument()
  })

  it('treats a missing private Python runtime as an app repair issue', async () => {
    vi.mocked(desktopClient.getSettings).mockRejectedValueOnce(new Error('Python 3.9 or later is required.'))
    renderApp('/onboarding')

    expect(await screen.findByRole('heading', { name: 'Repair Expletive Deleted' })).toBeInTheDocument()
    expect(screen.queryByText(/Install Python/i)).not.toBeInTheDocument()
  })

  it('keeps a Karaoke draft without running Queue polling off the Queue route', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderApp('/settings')

    const karaoke = await screen.findByRole('button', { name: 'Karaoke' })
    await user.click(karaoke)
    expect(karaoke).toHaveAttribute('aria-pressed', 'true')

    await act(async () => { await vi.advanceTimersByTimeAsync(3_200) })

    expect(karaoke).toHaveAttribute('aria-pressed', 'true')
    expect(desktopClient.getSettings).toHaveBeenCalledTimes(1)
    expect(desktopClient.listLibrary).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('saves Karaoke and reloads it in a new renderer session', async () => {
    const user = userEvent.setup()
    const first = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Karaoke' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(desktopClient.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ censoring: expect.objectContaining({ stereo_method: 'karaoke' }) }),
      expect.objectContaining({ revision: expect.any(String) }),
    ))
    first.unmount()

    renderApp('/settings')
    expect(await screen.findByRole('button', { name: 'Karaoke' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('saves automatic promotion from the transcript queue to the transcode queue', async () => {
    const user = userEvent.setup()
    renderApp('/settings')

    const automation = await screen.findByRole('checkbox', { name: /Automatically create a censored copy after transcription/ })
    expect(automation).not.toBeChecked()
    await user.click(automation)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(desktopClient.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        processing: expect.objectContaining({ auto_censor_after_transcription: true }),
      }),
      expect.objectContaining({ revision: expect.any(String) }),
    ))
  })

  it('saves automatic processing for completed YouTube downloads', async () => {
    const user = userEvent.setup()
    renderApp('/settings')

    const automation = await screen.findByRole('checkbox', { name: /Automatically process YouTube downloads/ })
    expect(automation).not.toBeChecked()
    await user.click(automation)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(desktopClient.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        processing: expect.objectContaining({ auto_transcode_youtube_downloads: true }),
      }),
      expect.objectContaining({ revision: expect.any(String) }),
    ))
  })

  it('discards a draft locally and disables actions when the form is clean', async () => {
    const user = userEvent.setup()
    renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Karaoke' }))

    const discard = screen.getByRole('button', { name: 'Discard' })
    expect(discard).toBeEnabled()
    await user.click(discard)

    expect(screen.getByRole('button', { name: 'Drop audio' })).toHaveAttribute('aria-pressed', 'true')
    expect(discard).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('presents blank runtime paths as automatic detection rather than missing setup', async () => {
    renderApp('/settings')

    expect(await screen.findByLabelText('FFmpeg path override')).toHaveAttribute(
      'placeholder',
      'Using automatic detection',
    )
    expect(screen.getByLabelText('FFprobe path override')).toHaveAttribute(
      'placeholder',
      'Using automatic detection',
    )
    expect(screen.getByText(/they do not add FFmpeg command-line flags/i)).toBeInTheDocument()
    expect(screen.getByText('Processing components and speech model are verified.')).toBeInTheDocument()
  })

  it('keeps user-managed FFmpeg paths available with bundled private Python', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValueOnce({
      ...readyCapabilities,
      processing_ready: true,
      app_runtime: 'ready',
      app_runtime_source: 'bundled',
      app_runtime_detail: 'Application components are verified.',
      speech_model: 'ready',
    })
    renderApp('/settings')

    expect(await screen.findByText(/Private Python came with Expletive Deleted/i)).toBeInTheDocument()
    expect(screen.getByLabelText('FFmpeg path override')).toBeInTheDocument()
    expect(screen.getByLabelText('FFprobe path override')).toBeInTheDocument()
    expect(screen.getByLabelText('Whisper model location')).toBeInTheDocument()
  })

  it('opens optional Ko-fi support only after an explicit Settings action', async () => {
    const user = userEvent.setup()
    renderApp('/settings')

    const support = await screen.findByRole('button', { name: 'Support development' })
    expect(screen.getByText(/does not unlock features or priority service/i)).toBeInTheDocument()
    expect(desktopClient.openExternal).not.toHaveBeenCalled()

    await user.click(support)
    expect(desktopClient.openExternal).toHaveBeenCalledWith('https://ko-fi.com/nicholaserotas')
  })

  it('retains the draft and reports an error when saving fails', async () => {
    vi.mocked(desktopClient.updateSettings).mockRejectedValueOnce(new Error('Disk is read-only'))
    const user = userEvent.setup()
    renderApp('/settings')
    const karaoke = await screen.findByRole('button', { name: 'Karaoke' })
    await user.click(karaoke)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Disk is read-only')
    expect(karaoke).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it.each(['completed', 'failed'] as const)('refreshes the persisted cache path after installing a Whisper model (%s)', async (status) => {
    const managedCache = 'C:\\Users\\Parent\\AppData\\Local\\ExpletiveDeleted\\models\\whisper'
    vi.mocked(desktopClient.getCapabilities).mockImplementation(async () => ({
      ...readyCapabilities,
      ready: persisted.runtime.whisper_cache !== null,
      processing_ready: false,
      app_runtime: 'ready',
      app_runtime_source: 'development',
      speech_model: persisted.runtime.whisper_cache !== null ? 'ready' : 'missing',
      whisper_model_ready: persisted.runtime.whisper_cache !== null,
    }))
    vi.mocked(desktopClient.installDependencies).mockImplementationOnce(async () => {
      persisted.runtime.whisper_cache = managedCache
      return {
        install_id: 'install-job',
        status,
        action_id: null,
        action_index: null,
        action_count: null,
        phase: 'completed',
        message: 'Installation complete and verified',
        completed_bytes: null,
        total_bytes: null,
        started_at: new Date().toISOString(),
        error: status === 'failed' ? 'A later component failed' : null,
      }
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByText('Whisper large-v3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download large-v3 model' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await screen.findByText(status === 'failed' ? 'A later component failed' : 'Installation complete and verified')
    await user.click(screen.getByRole('link', { name: 'Settings' }))

    expect(await screen.findByDisplayValue(managedCache)).toBeInTheDocument()
    expect(desktopClient.getSettings).toHaveBeenCalledTimes(2)
  })

  it('renders the empty Queue and performs a Dictionary add through typed actions', async () => {
    const user = userEvent.setup()
    renderApp('/')
    expect(await screen.findByText('Drop media here to add it')).toBeInTheDocument()
    expect(screen.getByText(/Transcription may miss words or get their timing wrong/)).toBeInTheDocument()
    expect(screen.getByText(/Progress and cancellation can pause/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Dictionary' }))
    await user.type(await screen.findByRole('textbox', { name: 'Word or phrase' }), 'example')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(desktopClient.updateDictionary).toHaveBeenCalledWith(
      'add',
      'censor',
      'example',
    ))
  })

  it('requires confirmation to reveal censored words while leaving exclusions visible', async () => {
    vi.mocked(desktopClient.getDictionaryInfo).mockResolvedValueOnce({
      dictionary_path: 'C:\\Users\\Parent\\AppData\\Local\\ExpletiveDeleted\\dictionary',
      schema_version: 2,
      seeded_from_default_version: 1,
    })
    vi.mocked(desktopClient.getDictionaryExclusions).mockResolvedValue({
      target: 'exclude',
      items: [{ value: 'example-exclusion', added_at: '2026-09-01T12:00:00Z', source: 'user' }],
      total: 1, page: 1, page_size: 25, total_pages: 1,
    })
    vi.mocked(desktopClient.getCensoredWords).mockResolvedValueOnce({
      target: 'censor',
      items: [
        { value: 'example-censor-one', added_at: '1970-01-01T00:00:00Z', source: 'default' },
        { value: 'example-censor-two', added_at: '2026-09-01T13:00:00Z', source: 'imported' },
      ],
      total: 2, page: 1, page_size: 25, total_pages: 1,
    })

    const user = userEvent.setup()
    renderApp('/dictionary')

    expect(await screen.findByText('example-exclusion')).toBeInTheDocument()
    expect(screen.queryByText('example-censor-one')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove example-censor-one' })).not.toBeInTheDocument()
    expect(screen.getByText('Format 2 · defaults 1')).toBeInTheDocument()
    expect(screen.getByText('User')).toBeInTheDocument()
    expect(desktopClient.getDictionaryInfo).toHaveBeenCalledOnce()
    expect(desktopClient.getDictionaryExclusions).toHaveBeenCalledOnce()
    expect(desktopClient.getDiscoveredWords).toHaveBeenCalledOnce()
    expect(desktopClient.getCensoredWords).not.toHaveBeenCalled()
    expect(desktopClient.listLibrary).not.toHaveBeenCalled()
    expect(desktopClient.listArchive).not.toHaveBeenCalled()
    expect(desktopClient.listJobs).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Censored words' }))
    let confirmation = screen.getByRole('dialog', { name: 'Reveal censored words?' })
    expect(screen.queryByText('example-censor-one')).not.toBeInTheDocument()
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }))
    expect(desktopClient.getCensoredWords).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Censored words' }))
    confirmation = screen.getByRole('dialog', { name: 'Reveal censored words?' })
    await user.click(within(confirmation).getByRole('button', { name: 'Reveal words' }))
    expect(await screen.findByText('example-censor-one')).toBeInTheDocument()
    expect(desktopClient.getCensoredWords).toHaveBeenCalledOnce()
    expect(screen.getByText('example-censor-two')).toBeInTheDocument()
    expect(screen.getByText('Default', { selector: 'td' })).toBeInTheDocument()
    expect(screen.getByText('Imported')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Exclusions' }))
    expect(screen.queryByText('example-censor-one')).not.toBeInTheDocument()
    expect(await screen.findByText('example-exclusion')).toBeInTheDocument()
  })

  it('confirms restore and delegates dictionary pickers to native operations', async () => {
    const user = userEvent.setup()
    renderApp('/dictionary')

    await user.click(await screen.findByRole('button', { name: 'Restore defaults' }))
    expect(desktopClient.restoreDictionaryDefaults).not.toHaveBeenCalled()
    const confirmation = screen.getByRole('dialog', { name: 'Restore default dictionary?' })
    await user.click(within(confirmation).getByRole('button', { name: 'Restore defaults' }))
    await waitFor(() => expect(desktopClient.restoreDictionaryDefaults).toHaveBeenCalledOnce())

    await user.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(desktopClient.importDictionary).toHaveBeenCalledWith())
    await user.click(screen.getByRole('button', { name: 'Export' }))
    await waitFor(() => expect(desktopClient.exportDictionary).toHaveBeenCalledWith())
  })

  it.each(['Import', 'Export'] as const)('shows native %s picker failures', async (action) => {
    const user = userEvent.setup()
    const operation = action === 'Import' ? desktopClient.importDictionary : desktopClient.exportDictionary
    vi.mocked(operation).mockRejectedValueOnce(new Error('Native picker could not open'))
    renderApp('/dictionary')
    await user.click(await screen.findByRole('button', { name: action }))
    expect(await screen.findByText('Native picker could not open')).toBeInTheDocument()
  })

  it('does not announce a cancelled export as a saved backup', async () => {
    const user = userEvent.setup()
    vi.mocked(desktopClient.exportDictionary).mockResolvedValueOnce({ canceled: true })
    renderApp('/dictionary')
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    await waitFor(() => expect(desktopClient.exportDictionary).toHaveBeenCalledOnce())
    expect(screen.queryByText(/Exported dictionary to/)).not.toBeInTheDocument()
  })

  it('turns a stalled Dictionary request into a retryable error', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(desktopClient.getDictionaryExclusions).mockImplementationOnce(
      () => new Promise(() => undefined),
    )

    renderApp('/dictionary')

    expect(screen.getByRole('textbox', { name: 'Word or phrase' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Censored words' })).toBeInTheDocument()
    expect(screen.getByText('Loading dictionary entries')).toBeInTheDocument()
    expect(screen.queryByText('No matching entries.')).not.toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(screen.getByText(/censor dictionary did not respond/i)).toBeInTheDocument()
  })

  it('submits row actions to the transcript lane only', async () => {
    const source = 'C:\\Media\\Ready\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source,
      status: 'ready',
      date_added: '2026-09-01T12:00:00Z',
      transcript: null,
      output: null,
      duration_seconds: null,
    }])
    const user = userEvent.setup()
    renderApp('/')

    await screen.findByText('movie.mkv')
    await user.click(await screen.findByRole('button', { name: 'Transcribe only' }))
    await waitFor(() => expect(desktopClient.submitJob).toHaveBeenCalledWith(source, 'report_only'))
    expect(screen.queryByRole('button', { name: 'Transcribe + Transcode' })).not.toBeInTheDocument()
  })

  it('offers the missing YouTube components from the download dialog', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities,
      ytdlp: false,
      js_runtime: false,
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.click(screen.getByRole('button', { name: 'Review YouTube setup' }))

    await waitFor(() => expect(desktopClient.planDependencies).toHaveBeenCalledWith(['ytdlp', 'js_runtime']))
    expect(await screen.findByRole('button', { name: /Continue/ })).toBeInTheDocument()
  })

  it('shows a loader while adding a YouTube URL to the queue', async () => {
    let resolveDownload: () => void = () => undefined
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({ ...readyCapabilities, ytdlp: true })
    vi.mocked(desktopClient.submitYoutubeDownload).mockImplementationOnce(
      () => new Promise((resolve) => { resolveDownload = () => resolve({
        id: 'youtube-job', source: 'https://youtu.be/dQw4w9WgXcQ', source_type: 'youtube',
        url: 'https://youtu.be/dQw4w9WgXcQ', video_id: 'dQw4w9WgXcQ', mode: 'copy', status: 'queued', progress_percent: null, error: null,
      }) }),
    )
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.type(screen.getByLabelText('YouTube URL'), 'https://youtu.be/dQw4w9WgXcQ')
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }))

    expect(screen.getByRole('button', { name: 'Adding to Queue…' })).toBeDisabled()
    await act(async () => resolveDownload())
  })

  it('requires Deno setup even when yt-dlp and local processing are ready', async () => {
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({
      ...readyCapabilities, js_runtime: false,
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByText('Local processing ready')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download from YouTube' }))
    expect(screen.queryByLabelText('YouTube URL')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Review YouTube setup' }))

    await waitFor(() => expect(desktopClient.planDependencies).toHaveBeenCalledWith(['js_runtime']))
    expect(desktopClient.submitYoutubeDownload).not.toHaveBeenCalled()
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()
  })

  it.each([
    ['youtube_challenge_failed', ['ytdlp']],
    ['javascript_runtime_required', ['js_runtime']],
  ] as const)('offers recovery for metadata failure %s without losing the URL', async (code, components) => {
    const url = 'https://youtu.be/dQw4w9WgXcQ'
    vi.mocked(desktopClient.submitYoutubeDownload).mockRejectedValueOnce(
      Object.assign(new Error('YouTube verification failed'), { code, diagnostic: 'solver diagnostic' }),
    )
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.type(screen.getByLabelText('YouTube URL'), url)
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }))

    const dialog = screen.getByRole('dialog', { name: 'Download from YouTube' })
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    await user.click(within(dialog).getByText('Technical details'))
    expect(within(dialog).getByText('solver diagnostic')).toBeInTheDocument()
    expect(screen.getByLabelText('YouTube URL')).toHaveValue(url)
    expect(desktopClient.planDependencies).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Review YouTube setup' }))
    await waitFor(() => expect(desktopClient.planDependencies).toHaveBeenCalledWith([...components]))
    await user.click(within(await screen.findByRole('dialog', { name: 'Retrieve required components?' })).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByLabelText('YouTube URL')).toHaveValue(url)
    expect(desktopClient.installDependencies).not.toHaveBeenCalled()
  })

  it('allows a signed-in browser session when adding a YouTube URL', async () => {
    const url = 'https://youtu.be/dQw4w9WgXcQ'
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({ ...readyCapabilities, ytdlp: true })
    vi.mocked(desktopClient.submitYoutubeDownload).mockResolvedValue({
      id: 'youtube-job', source: url, source_type: 'youtube', url, video_id: 'dQw4w9WgXcQ',
      mode: 'copy', status: 'queued', progress_percent: null, error: null,
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.type(screen.getByLabelText('YouTube URL'), url)
    await user.click(screen.getByLabelText('Use my signed-in browser session'))
    await user.selectOptions(screen.getByLabelText('Browser session'), 'edge')
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }))

    await waitFor(() => expect(desktopClient.submitYoutubeDownload).toHaveBeenCalledWith(url, undefined, 'edge'))
  })

  it('requires explicit browser choices after YouTube authentication fails', async () => {
    const url = 'https://youtu.be/dQw4w9WgXcQ'
    const authenticationError = Object.assign(new Error('YouTube requires authentication or verification'), {
      code: 'authentication_required',
    })
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({ ...readyCapabilities, ytdlp: true })
    vi.mocked(desktopClient.submitYoutubeDownload)
      .mockRejectedValueOnce(authenticationError)
      .mockResolvedValueOnce({
        id: 'youtube-job', source: url, source_type: 'youtube', url, video_id: 'dQw4w9WgXcQ',
        mode: 'copy', status: 'queued', progress_percent: null, error: null,
      })
    const openExternal = vi.spyOn(desktopClient, 'openExternal').mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.type(screen.getByLabelText('YouTube URL'), url)
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }))
    expect(await screen.findByRole('heading', { name: 'YouTube needs your browser session' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open YouTube' }))
    expect(openExternal).toHaveBeenCalledWith('https://www.youtube.com/')
    expect(desktopClient.submitYoutubeDownload).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'YouTube needs your browser session' })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Browser session'), 'edge')
    await user.click(screen.getByRole('button', { name: 'Retry with Microsoft Edge' }))
    await waitFor(() => expect(desktopClient.submitYoutubeDownload).toHaveBeenLastCalledWith(url, undefined, 'edge'))
  })

  it('suggests another browser when Windows cannot read Chrome cookies', async () => {
    const url = 'https://youtu.be/dQw4w9WgXcQ'
    const cookieError = Object.assign(new Error('The selected browser session could not be read'), {
      code: 'browser_cookies_unavailable',
      diagnostic: 'ERROR: Could not copy Chrome cookie database',
    })
    vi.mocked(desktopClient.getCapabilities).mockResolvedValue({ ...readyCapabilities, ytdlp: true })
    vi.mocked(desktopClient.submitYoutubeDownload).mockRejectedValueOnce(cookieError)
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Download from YouTube' }))
    await user.type(screen.getByLabelText('YouTube URL'), url)
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }))

    expect(await screen.findByText('Windows blocks yt-dlp from reading Chrome, Edge, and Brave cookie databases on many current versions of those browsers, even after fully closing them. This is a known limitation outside of this application\u2019s control.')).toBeInTheDocument()
    expect(screen.getByLabelText('Browser session')).toHaveValue('firefox')
    await user.click(screen.getByText('Technical details'))
    expect(screen.getByText('ERROR: Could not copy Chrome cookie database')).toBeInTheDocument()
  })

  it('offers finished files a fresh transcript and recensor action', async () => {
    const source = 'C:\\Media\\Ready\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source,
      status: 'finished',
      date_added: '2026-09-01T12:00:00Z',
      transcript: 'C:\\Media\\Transcripts\\movie-transcript.json',
      output: 'C:\\Media\\Finished\\movie-censored.mkv',
      duration_seconds: null,
    }])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Recensor' }))
    await waitFor(() => expect(desktopClient.submitJob).toHaveBeenCalledWith(
      source,
      'censor',
      { overwrite_output: true },
    ))

    await user.click(await screen.findByRole('button', { name: 'Retranscribe' }))
    await waitFor(() => expect(desktopClient.submitJob).toHaveBeenCalledWith(
      source,
      'report_only',
      { force_transcribe: true },
    ))

    expect(screen.queryByRole('button', { name: 'Retranscode' })).not.toBeInTheDocument()
  })

  it('defaults reviews to discovered words and shows timestamped censored words on request', async () => {
    const source = 'C:\\Media\\Ready\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source,
      status: 'finished',
      date_added: '2026-09-01T12:00:00Z',
      transcript: 'C:\\Media\\Transcripts\\movie-transcript.json',
      output: 'C:\\Media\\Finished\\movie-censored.mkv',
      duration_seconds: null,
    }])
    vi.mocked(desktopClient.getReview).mockResolvedValueOnce({
      source,
      candidates: [{ word: 'unclassified', start: 12.5, end: 13.1 }],
      censored: [{ word: 'forbidden', start: 20.5, end: 21.1 }],
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Review words' }))
    const dialog = await screen.findByRole('dialog', { name: 'Review discovered words' })
    expect(within(dialog).getByText('unclassified')).toBeInTheDocument()
    expect(within(dialog).queryByText('forbidden')).not.toBeInTheDocument()
    expect(within(dialog).getByText(/13s in/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Censored words (1)' }))
    expect(within(dialog).getByText('forbidden')).toBeInTheDocument()
    expect(within(dialog).getByText(/21s in/)).toBeInTheDocument()
    expect(within(dialog).queryByText('unclassified')).not.toBeInTheDocument()
  })

  it('queues selected files in displayed order and retains rejected selections', async () => {
    const alpha = 'C:\\Media\\Ready\\alpha.mkv'
    const zulu = 'C:\\Media\\Ready\\zulu.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([
      { source: zulu, status: 'ready', date_added: '2026-09-02T12:00:00Z', transcript: null, output: null, duration_seconds: null },
      { source: alpha, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null },
    ])
    vi.mocked(desktopClient.submitJobs).mockResolvedValueOnce([
      {
        source: alpha,
        status: 'queued',
        job: { id: 'alpha-job', source: alpha, mode: 'report_only', status: 'queued', progress_percent: 0, error: null },
      },
      { source: zulu, status: 'rejected', code: 'already_queued', detail: 'Already queued' },
    ])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Select all shown' }))
    await user.click(screen.getByRole('button', { name: 'Queue transcript' }))

    await waitFor(() => expect(desktopClient.submitJobs).toHaveBeenCalledWith([alpha, zulu], 'report_only'))
    expect(screen.getByRole('checkbox', { name: 'Select alpha.mkv' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Select zulu.mkv' })).toBeChecked()
    expect(await screen.findByRole('alert')).toHaveTextContent('1 queued; 1 could not be queued')
  })

  it('queues selected verified transcripts in the censor lane', async () => {
    const source = 'C:\\Media\\Ready\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source,
      status: 'transcribed',
      date_added: '2026-09-01T12:00:00Z',
      transcript: 'C:\\Media\\Transcripts\\movie-transcript.json',
      output: null,
      duration_seconds: null,
    }])
    vi.mocked(desktopClient.submitJobs).mockResolvedValueOnce([{
      source,
      status: 'queued',
      job: { id: 'censor-job', source, mode: 'censor', status: 'queued', progress_percent: 0, error: null },
    }])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: /Transcribed 1/ }))
    await user.click(screen.getByRole('button', { name: 'Select all shown' }))
    await user.click(screen.getByRole('button', { name: 'Queue censor' }))

    await waitFor(() => expect(desktopClient.submitJobs).toHaveBeenCalledWith([source], 'censor'))
  })

  it('censors an individual verified transcript from its row', async () => {
    const source = 'C:\\Media\\Ready\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source,
      status: 'transcribed',
      date_added: '2026-09-01T12:00:00Z',
      transcript: 'C:\\Media\\Transcripts\\movie-transcript.json',
      output: null,
      duration_seconds: null,
    }])
    vi.mocked(desktopClient.submitJob).mockResolvedValue({
      id: 'censor-job', source, mode: 'censor', status: 'queued', progress_percent: 0, error: null,
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Censor' }))

    await waitFor(() => expect(desktopClient.submitJob).toHaveBeenCalledWith(source, 'censor'))
  })

  it('shows queue positions, filters active and waiting work, and removes only a waiting job', async () => {
    const active = 'C:\\Media\\Ready\\active.mkv'
    const first = 'C:\\Media\\Ready\\first.mkv'
    const second = 'C:\\Media\\Ready\\second.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([
      { source: second, status: 'ready', date_added: '2026-09-03T12:00:00Z', transcript: null, output: null, duration_seconds: null },
      { source: active, status: 'ready', date_added: '2026-09-02T12:00:00Z', transcript: null, output: null, duration_seconds: null },
      { source: first, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null },
    ])
    vi.mocked(desktopClient.listJobs).mockResolvedValue([
      { id: 'active-job', source: active, mode: 'censor', status: 'transcribing', progress_percent: 20, error: null },
      { id: 'first-job', source: first, mode: 'report_only', status: 'queued', progress_percent: 0, error: null },
      { id: 'second-job', source: second, mode: 'censor', status: 'queued', progress_percent: 0, error: null },
    ])
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByText('#1')).toBeInTheDocument()
    expect(screen.getByText('#2')).toBeInTheDocument()
    expect(screen.getByText('Queued: transcript')).toBeInTheDocument()
    expect(screen.getByText('Queued: transcode')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel active job' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Queued 2/ }))
    expect(screen.getByText('active.mkv')).toBeInTheDocument()
    expect(screen.getByText('first.mkv')).toBeInTheDocument()
    expect(screen.getByText('second.mkv')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Remove from queue' })[0])
    await waitFor(() => expect(desktopClient.cancelJob).toHaveBeenCalledWith('first-job'))
    expect(desktopClient.cancelJob).not.toHaveBeenCalledWith('active-job')
  })

  it('shows a copying job before its file is available in Ready', async () => {
    const source = 'C:\\Outside\\movie.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([])
    vi.mocked(desktopClient.listJobs).mockResolvedValue([{
      id: 'copy-job', source, mode: 'copy', status: 'copying', progress_percent: 25, error: null,
    }])
    renderApp('/')

    expect(await screen.findByText('movie.mkv')).toBeInTheDocument()
    expect(screen.getByText('Copying')).toBeInTheDocument()
    expect(screen.getByText('25%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Select movie.mkv' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Transcribe only' })).not.toBeInTheDocument()
  })

  it('shows transcription preparation without a fabricated percentage and explains progress gaps', async () => {
    const source = 'C:\\Media\\Ready\\long.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null,
    }])
    vi.mocked(desktopClient.listJobs).mockResolvedValue([{
      id: 'long-job', source, mode: 'report_only', status: 'transcribing', progress_percent: null, error: null,
    }])
    vi.mocked(desktopClient.listJobEvents).mockResolvedValue([{
      event: 'progress', job_id: 'long-job', sequence: 1, stage: 'transcribing', percent: null,
      eta_seconds: null, fps: null, message: 'Preparing audio for transcription',
    }])
    renderApp('/')

    expect(await screen.findByText('Preparing audio for transcription')).toBeInTheDocument()
    expect(screen.getByText(/an unchanged percentage does not necessarily mean/)).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Transcription progress' })).not.toHaveAttribute('aria-valuenow')
  })

  it('shows one overall transcription estimate, measured progress and speed', async () => {
    const source = 'C:\\Media\\Ready\\long.mkv'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: 399,
    }])
    vi.mocked(desktopClient.listJobs).mockResolvedValue([{
      id: 'long-job', source, mode: 'report_only', status: 'transcribing', progress_percent: 80, error: null,
    }])
    vi.mocked(desktopClient.listJobEvents).mockResolvedValue([{
      event: 'progress', job_id: 'long-job', sequence: 2, stage: 'transcribing', percent: 80,
      eta_seconds: 20, fps: null, speed: 1.5, message: 'Transcribing audio',
    }])
    renderApp('/')

    expect(await screen.findByText('speed 1.50x · About 20s left')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Transcription progress' })).toHaveAttribute('aria-valuenow', '80')
    expect(screen.getByText('80%')).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
  })

  it('shows actionable transcription failure guidance and retry', async () => {
    const source = 'C:\\Media\\Ready\\long.mkv'
    const detail = 'Transcription stopped unexpectedly. The original and any existing transcript are preserved. Close other apps and retry; limited memory may be a cause.'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null,
    }])
    vi.mocked(desktopClient.listJobs).mockResolvedValue([{
      id: 'failed-job', source, mode: 'report_only', status: 'failed', progress_percent: null,
      error: { code: 'processing_failed', message: 'Media processing failed', detail, retryable: true, diagnostic: null },
    }])
    renderApp('/')

    expect(await screen.findByText(detail)).toHaveClass('row-detail-error')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('offers a managed JavaScript runtime download when yt-dlp cannot solve the YouTube challenge', async () => {
    const source = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    vi.mocked(desktopClient.listDownloads).mockResolvedValue([{
      id: 'youtube-job', source, source_type: 'youtube', url: source, video_id: 'dQw4w9WgXcQ',
      mode: 'copy', status: 'failed', progress_percent: null,
      error: {
        code: 'javascript_runtime_required',
        message: "YouTube requires a JavaScript runtime that yt-dlp could not find",
        detail: 'n challenge solving failed',
        retryable: true,
        diagnostic: 'Install Deno to solve YouTube\u2019s JavaScript challenge.',
      },
    }])
    const user = userEvent.setup()
    renderApp('/')

    const button = await screen.findByRole('button', { name: 'Download JavaScript runtime' })
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
    await user.click(button)

    await waitFor(() => expect(desktopClient.planDependencies).toHaveBeenCalledWith(['js_runtime']))
    expect(await screen.findByRole('button', { name: /Continue/ })).toBeInTheDocument()
  })

  it('renders an active YouTube download as remote media', async () => {
    const source = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    vi.mocked(desktopClient.listDownloads).mockResolvedValue([{
      id: 'youtube-job', source, source_type: 'youtube', url: source, video_id: 'dQw4w9WgXcQ',
      title: 'Example YouTube Video', mode: 'copy', status: 'downloading', progress_percent: 25, error: null,
    }])
    vi.mocked(desktopClient.listDownloadEvents).mockResolvedValue([{
      event: 'stage', job_id: 'youtube-job', sequence: 1, stage: 'downloading', percent: 25,
      eta_seconds: null, fps: null, message: 'Downloading video',
    }])
    renderApp('/')

    expect(await screen.findAllByText('Example YouTube Video')).toHaveLength(1)
    expect(screen.getByText('YT')).toBeInTheDocument()
    expect(screen.queryByText('Invalid Date')).not.toBeInTheDocument()
  })

  it('shows completed YouTube media through its local Ready row', async () => {
    const source = 'C:\\Media\\Ready\\Example YouTube Video [dQw4w9WgXcQ].mp4'
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
      source, status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null,
    }])
    vi.mocked(desktopClient.listDownloads).mockResolvedValue([{
      id: 'youtube-job', source: 'https://youtu.be/dQw4w9WgXcQ', source_type: 'youtube',
      url: 'https://youtu.be/dQw4w9WgXcQ', video_id: 'dQw4w9WgXcQ', title: 'Example YouTube Video',
      mode: 'copy', status: 'completed', progress_percent: 100, error: null,
    }])
    renderApp('/')

    expect(await screen.findByText('Example YouTube Video [dQw4w9WgXcQ].mp4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Transcribe only' })).toBeInTheDocument()
    expect(screen.queryByText('Example YouTube Video', { exact: true })).not.toBeInTheDocument()
  })

  it('shows preparation as an indeterminate compatibility step', async () => {
    const source = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    vi.mocked(desktopClient.listDownloads).mockResolvedValue([{
      id: 'youtube-job', source, source_type: 'youtube', url: source, video_id: 'dQw4w9WgXcQ',
      title: 'Example YouTube Video', mode: 'copy', status: 'preparing', progress_percent: null, error: null,
    }])
    vi.mocked(desktopClient.listDownloadEvents).mockResolvedValue([{
      event: 'stage', job_id: 'youtube-job', sequence: 1, stage: 'preparing', percent: null,
      eta_seconds: null, fps: null, message: 'Preparing H.264/AAC MP4',
    }])
    renderApp('/')

    expect(await screen.findByText('Preparing H.264/AAC MP4')).toBeInTheDocument()
    expect(screen.queryByText('100%')).not.toBeInTheDocument()
  })

  it('sorts visible queue rows by file name', async () => {
    vi.mocked(desktopClient.listLibrary).mockResolvedValue([
      { source: 'C:\\Media\\Ready\\zulu.mkv', status: 'ready', date_added: '2026-09-02T12:00:00Z', transcript: null, output: null, duration_seconds: null },
      { source: 'C:\\Media\\Ready\\alpha.mkv', status: 'ready', date_added: '2026-09-01T12:00:00Z', transcript: null, output: null, duration_seconds: null },
    ])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'File' }))
    expect(screen.getByRole('separator', { name: 'Resize File column' })).toBeInTheDocument()
    const fileRows = screen.getAllByRole('row').slice(1)
    expect(fileRows[0]).toHaveTextContent('alpha.mkv')
    expect(fileRows[1]).toHaveTextContent('zulu.mkv')
  })

  it.each(['queued', 'transcribing', 'censoring', 'verifying'] as const)(
    'allows eligible files to be archived while an unrelated job is %s', async (status) => {
      const user = userEvent.setup()
      const sources = ['finished', 'transcribed'].map((name) => `C:/Media/Ready/${name}.mkv`)
      vi.mocked(desktopClient.listLibrary).mockResolvedValue(sources.map((source, index) => ({
        source, status: index === 0 ? 'finished' : 'transcribed', date_added: '2026-09-01T12:00:00Z',
        transcript: 'C:/Media/Transcripts/movie.json', output: index === 0 ? 'C:/Media/Finished/movie.mkv' : null,
        duration_seconds: null,
      })))
      vi.mocked(desktopClient.listJobs).mockResolvedValue([{
        id: 'unrelated', source: 'C:/Media/Ready/other.mkv', mode: 'censor', status, progress_percent: 25, error: null,
      }])
      renderApp('/')

      const buttons = await screen.findAllByRole('button', { name: /^archive$/i })
      expect(buttons).toHaveLength(2)
      for (const button of buttons) expect(button).toBeEnabled()
      await user.click(buttons[0])
      await waitFor(() => expect(desktopClient.archiveSource).toHaveBeenCalledWith(sources[0]))
      await waitFor(() => expect(buttons[1]).toBeEnabled())
      await user.click(buttons[1])
      await waitFor(() => expect(desktopClient.archiveSource).toHaveBeenCalledWith(sources[1]))
      expect(desktopClient.cancelJob).not.toHaveBeenCalled()
      expect(desktopClient.submitJob).not.toHaveBeenCalled()
    },
  )

  it.each(['queued', 'transcribing', 'censoring', 'verifying'] as const)(
    'disables Archive for its own %s job even with later terminal history', async (status) => {
      const source = 'C:/Media/Ready/movie.mkv'
      vi.mocked(desktopClient.listLibrary).mockResolvedValue([{
        source, status: 'finished', date_added: '2026-09-01T12:00:00Z', transcript: null, output: 'C:/Media/Finished/movie.mkv', duration_seconds: null,
      }])
      vi.mocked(desktopClient.listJobs).mockResolvedValue([
        { id: 'pending', source, mode: 'censor', status, progress_percent: 25, error: null },
        { id: 'history', source, mode: 'censor', status: 'completed', progress_percent: 100, error: null },
      ])
      renderApp('/')

      if (status === 'queued') {
        expect(await screen.findByRole('button', { name: /^archive$/i })).toBeDisabled()
      } else {
        // Running jobs use the active-job panel, which exposes only cancellation.
        await screen.findByRole('button', { name: /cancel job/i })
        expect(screen.queryByRole('button', { name: /^archive$/i })).not.toBeInTheDocument()
      }
      expect(desktopClient.archiveSource).not.toHaveBeenCalled()
    },
  )

  it('shows archived originals in the Queue archive view', async () => {
    vi.mocked(desktopClient.listArchive).mockResolvedValueOnce([{
      source: 'C:\\Media\\Processed\\movie.mkv',
      relative_path: 'movie.mkv',
      size_bytes: 2_048,
      archived_at: '2026-08-28T12:00:00+00:00',
    }])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('tab', { name: /archive/i }))
    expect((await screen.findAllByText('movie.mkv')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Return to Queue' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument()
  })

  it('returns an archived original to Ready', async () => {
    const source = 'C:\\Media\\Processed\\movie.mkv'
    vi.mocked(desktopClient.listArchive).mockResolvedValue([{
      source,
      relative_path: 'movie.mkv',
      size_bytes: 2_048,
      archived_at: '2026-08-28T12:00:00+00:00',
    }])
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('tab', { name: /archive/i }))
    await user.click(screen.getByRole('button', { name: 'Return to Queue' }))

    await waitFor(() => expect(desktopClient.restoreArchiveSource).toHaveBeenCalledWith(source))
  })
})
