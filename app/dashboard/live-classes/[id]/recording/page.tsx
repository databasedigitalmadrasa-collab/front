"use client"

import { useEffect, useState, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  ArrowLeft,
  Calendar,
  Clock,
  FileText,
  Sparkles,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Film,
  Video,
  ExternalLink,
  RefreshCw,
} from "lucide-react"
import { dmApi } from "@/lib/dm-api"

interface LiveClass {
  id: number
  title: string
  description: string | null
  scheduled_at: string
  duration_minutes: number
  status: "scheduled" | "live" | "ended" | "cancelled"
  thumbnail_url: string | null
  recording_url: string | null
  recording_status: string
  recording_duration: number | null
  recording_size_bytes: number | null
  plan_id: number | null
}

/**
 * One file of the recording. A class is usually one, but a teacher who
 * reloaded the studio mid-lesson, or an OBS encoder that reconnected, leaves
 * several — played here in order as Part 1, Part 2, …
 */
interface RecordingSegment {
  id: number
  /**
   * A signed playback link from the API. The media bucket is private, so it
   * expires (after hours); `handleVideoError` fetches fresh ones.
   */
  url: string
  mime_type: string
  duration_seconds: number | null
  size_bytes: number | null
  started_at: string
}

interface RecordingResponse {
  success: boolean
  live_class: LiveClass
  recording_url: string | null
  recording_status: string
  recording_duration: number | null
  recording_size_bytes: number | null
  segments?: RecordingSegment[]
}

function formatDate(iso: string): string {
  if (!iso) return ""
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatSeconds(secs: number): string {
  const mins = Math.floor(secs / 60)
  const remainingSecs = Math.floor(secs % 60)
  return `${String(mins).padStart(2, "0")}:${String(remainingSecs).padStart(2, "0")}`
}

export default function StudentRecordingPlayerPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const videoRef = useRef<HTMLVideoElement>(null)
  const playerContainerRef = useRef<HTMLDivElement>(null)

  const [lc, setLc] = useState<LiveClass | null>(null)
  const [segments, setSegments] = useState<RecordingSegment[]>([])
  const [part, setPart] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Player State
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  // Playing was asked for but the next frames have not arrived yet.
  const [buffering, setBuffering] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  // Where to pick up after swapping in a fresh playback link, and whether one
  // has already been tried for the current failure.
  const resumeAtRef = useRef<number | null>(null)
  const relinkedRef = useRef(false)
  // Whether the video was playing when it failed, so the fresh link carries on
  // playing. Read from the element at the error: the browser's own 'pause'
  // follows the error and would otherwise have reset isPlaying.
  const resumePlayingRef = useRef(false)

  const fetchRecording = async () => {
    const res = await dmApi.get<RecordingResponse>(`/live-classes/${id}/recording`)
    setLoading(false)
    if (!res.ok || !res.data) {
      setError(res.error || "Failed to load recording.")
      return
    }
    setLc(res.data.live_class)
    setSegments(res.data.segments ?? [])
  }

  useEffect(() => {
    fetchRecording()
  }, [id])

  // Auto poll while the recording is still being saved
  const stillSaving =
    !!lc &&
    lc.status === "ended" &&
    lc.recording_status !== "ready" &&
    lc.recording_status !== "none" &&
    lc.recording_status !== "failed"
  useEffect(() => {
    if (stillSaving) {
      const timer = setInterval(() => {
        fetchRecording()
      }, 10000)
      return () => clearInterval(timer)
    }
  }, [stillSaving])

  // Start playback. play() is rejected when the browser refuses (autoplay
  // rules), and then the button shows Play again. It is also rejected when the
  // element is replaced (another part, a fresh link) or fails; that rejection
  // belongs to an element that is gone, and must not stop the new one.
  const startPlayback = (video: HTMLVideoElement) => {
    setIsPlaying(true)
    video.play().catch(() => {
      if (videoRef.current === video && !video.error) setIsPlaying(false)
    })
  }

  // Video Events
  const handlePlayPause = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused || video.ended) {
      startPlayback(video)
    } else {
      video.pause()
      setIsPlaying(false)
    }
  }

  const handleTimeUpdate = () => {
    if (!videoRef.current) return
    setCurrentTime(videoRef.current.currentTime)
  }

  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    relinkedRef.current = false
    const resumeAt = resumeAtRef.current ?? 0
    resumeAtRef.current = null
    const resumePlaying = resumePlayingRef.current
    resumePlayingRef.current = false
    if (Number.isFinite(video.duration)) {
      setDuration(video.duration)
      if (resumeAt) video.currentTime = resumeAt
      if (resumePlaying) startPlayback(video)
      return
    }
    // A file written by the browser's recorder (WebM especially) can arrive
    // without a duration in its header, which leaves the seek bar dead. Show
    // the server's figure, and seek to the far end once so the browser works
    // the real one out, then come back.
    setDuration(segments[part]?.duration_seconds ?? lc?.recording_duration ?? 0)
    const settle = () => {
      video.removeEventListener("timeupdate", settle)
      video.currentTime = resumeAt
      if (Number.isFinite(video.duration)) setDuration(video.duration)
      if (resumePlaying) startPlayback(video)
    }
    video.addEventListener("timeupdate", settle)
    video.currentTime = Number.MAX_SAFE_INTEGER
  }

  // Playback links expire. A tab left open past that gets an error on its next
  // byte-range request: fetch fresh links once and carry on from the same
  // spot. A second failure before the new link loads is a real one, and is
  // left to the browser's own error state rather than retried in a loop.
  const handleVideoError = () => {
    const video = videoRef.current
    if (!video || relinkedRef.current) return
    relinkedRef.current = true
    resumeAtRef.current = video.currentTime || null
    resumePlayingRef.current = !video.paused
    fetchRecording()
  }

  const selectPart = (index: number, autoplay: boolean) => {
    const video = videoRef.current
    if (index === part && video) {
      // The part already showing: start it again. Its element stays, so
      // nothing below (a new src, autoplay) would happen.
      video.currentTime = 0
      if (autoplay) startPlayback(video)
      return
    }
    setPart(index)
    setCurrentTime(0)
    setDuration(segments[index]?.duration_seconds ?? 0)
    setIsPlaying(autoplay)
    setBuffering(autoplay)
  }

  const handleEnded = () => {
    if (part + 1 < segments.length) selectPart(part + 1, true)
    else setIsPlaying(false)
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value)
    if (!videoRef.current) return
    videoRef.current.currentTime = time
    setCurrentTime(time)
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = Number(e.target.value)
    if (!videoRef.current) return
    videoRef.current.volume = vol
    setVolume(vol)
    setIsMuted(vol === 0)
  }

  const toggleMute = () => {
    if (!videoRef.current) return
    if (isMuted) {
      videoRef.current.volume = volume || 1
      setIsMuted(false)
    } else {
      videoRef.current.volume = 0
      setIsMuted(true)
    }
  }

  const handleSpeedChange = (rate: number) => {
    if (!videoRef.current) return
    videoRef.current.playbackRate = rate
    setPlaybackRate(rate)
  }

  const toggleFullscreen = () => {
    if (!playerContainerRef.current) return
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen().catch(() => null)
      setIsFullscreen(true)
    } else {
      document.exitFullscreen().catch(() => null)
      setIsFullscreen(false)
    }
  }

  const handleMouseMove = () => {
    setShowControls(true)
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current)
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false)
    }, 3000)
  }

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-slate-500">Loading recording player…</p>
        </div>
      </div>
    )
  }

  if (error || !lc) {
    return (
      <div className="p-6 max-w-xl mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto text-rose-500">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Recording Unavailable</h2>
        <p className="text-xs text-slate-500">{error || "Could not retrieve the recording for this session."}</p>
        <Link
          href="/dashboard/live-classes"
          className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold hover:bg-blue-700 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Live Classes
        </Link>
      </div>
    )
  }

  const isRecordingReady =
    lc.recording_status === "ready" &&
    !!lc.recording_url &&
    !lc.recording_url.includes("cloudflarestream.com") &&
    !lc.recording_url.includes("videodelivery.net")

  const isProcessing =
    lc.recording_status === "processing" ||
    (lc.status === "ended" && !isRecordingReady && lc.recording_status !== "none" && lc.recording_status !== "failed")

  const current = segments[part] ?? null
  const videoUrl = current?.url ?? lc.recording_url

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 font-sans">
      {/* ── Top Header Navigation ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/live-classes"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">{lc.title}</h1>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold px-2.5 py-0.5 rounded-md">
                Recorded Class
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Recorded on {formatDate(lc.scheduled_at)}</p>
          </div>
        </div>

        {/* Branding Badge */}
        <div className="inline-flex items-center gap-2 bg-slate-900 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs self-start sm:self-center">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
          <span>Powered by <span className="font-extrabold text-blue-400">Blaze</span> By WEM STUDIOS</span>
        </div>
      </div>

      {/* ── Video Player Area ────────────────────────────────────────────────── */}
      <div className="bg-slate-950 rounded-2xl overflow-hidden shadow-2xl border border-slate-800">
        {isRecordingReady ? (
          <div
            ref={playerContainerRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => isPlaying && setShowControls(false)}
            className="relative aspect-video w-full bg-black flex items-center justify-center group select-none"
          >
            <video
              key={videoUrl ?? ""}
              ref={videoRef}
              src={videoUrl!}
              poster={lc.thumbnail_url || undefined}
              autoPlay={isPlaying}
              // Start fetching as soon as the page opens, so pressing Play
              // starts the class instead of starting the download.
              preload="auto"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onWaiting={() => setBuffering(true)}
              onPlaying={() => setBuffering(false)}
              onCanPlay={() => setBuffering(false)}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onDurationChange={() => {
                const d = videoRef.current?.duration
                if (d && Number.isFinite(d)) setDuration(d)
              }}
              onEnded={handleEnded}
              onError={handleVideoError}
              onClick={handlePlayPause}
              className="w-full h-full object-contain cursor-pointer"
              playsInline
              // Recordings are watch-only for students: no download in the
              // browser's own controls (fullscreen shows them) and no
              // "Save video as…" on right-click.
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
            />

            {/* Loading spinner while playback waits for data */}
            {isPlaying && buffering && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" aria-live="polite">
                <div className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-xs font-semibold text-white">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Loading…</span>
                </div>
              </div>
            )}

            {/* Floating Play Button Overlay (when paused) */}
            {!isPlaying && (
              <button
                type="button"
                onClick={handlePlayPause}
                className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-xl hover:scale-110 transition-transform z-20"
                aria-label="Play video"
              >
                <Play className="w-7 h-7 fill-current ml-1" />
              </button>
            )}

            {/* Custom Video Controls Bar */}
            <div
              className={`absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent transition-opacity duration-300 z-30 flex flex-col gap-2.5 ${
                showControls ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
              }`}
            >
              {/* Progress Slider Bar */}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                  className="w-full h-1.5 bg-slate-700/80 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:h-2 transition-all"
                />
              </div>

              {/* Bottom Control Buttons */}
              <div className="flex items-center justify-between text-white text-xs font-semibold">
                <div className="flex items-center gap-3">
                  {/* Play / Pause */}
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    className="p-1.5 hover:text-blue-400 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                  </button>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={toggleMute} className="p-1.5 hover:text-blue-400">
                      {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      className="w-16 sm:w-20 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                    />
                  </div>

                  {/* Time Stamp */}
                  <div className="text-[11px] font-mono text-slate-300">
                    <span>{formatSeconds(currentTime)}</span>
                    <span className="mx-1 text-slate-500">/</span>
                    <span>{formatSeconds(duration)}</span>
                  </div>
                </div>

                {/* Right Controls */}
                <div className="flex items-center gap-2">
                  {/* Speed Selector */}
                  <div className="flex items-center gap-1 bg-white/10 px-2 py-1 rounded-lg text-[10px]">
                    {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => handleSpeedChange(rate)}
                        className={`px-1 rounded ${playbackRate === rate ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-white"}`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>

                  {/* Fullscreen */}
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="p-1.5 hover:text-blue-400 transition-colors"
                  >
                    {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : isProcessing ? (
          <div className="relative aspect-video w-full flex flex-col items-center justify-center p-8 text-center bg-slate-900 space-y-3">
            <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-2" />
            <h3 className="text-base font-bold text-white mb-1">Preparing the Recording</h3>
            <p className="text-xs text-slate-400 max-w-md">
              The class has ended and its recording is being saved. This usually takes a minute or two — this page updates by itself.
            </p>
            <button
              type="button"
              onClick={fetchRecording}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md mt-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Status Now</span>
            </button>
          </div>
        ) : (
          <div className="relative aspect-video w-full flex flex-col items-center justify-center p-8 text-center bg-slate-900">
            <Film className="w-12 h-12 text-slate-600 mb-3" />
            <h3 className="text-base font-bold text-white mb-1">Recording Not Available</h3>
            <p className="text-xs text-slate-400 max-w-md">
              No recording was saved for this live session.
            </p>
          </div>
        )}
      </div>

      {isRecordingReady && segments.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500">This class was recorded in {segments.length} parts:</span>
          {segments.map((segment, index) => (
            <button
              key={segment.id}
              type="button"
              onClick={() => selectPart(index, true)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                index === part
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Part {index + 1}
              {segment.duration_seconds ? (
                <span className="ml-1.5 font-mono text-[10px] opacity-75">{formatSeconds(segment.duration_seconds)}</span>
              ) : null}
            </button>
          ))}
        </div>
      )}

      {/* ── Metadata & Details Panel ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">About this Class</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">Date Recorded</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">{formatDate(lc.scheduled_at)}</p>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">Duration</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">
                {lc.recording_duration ? formatSeconds(lc.recording_duration) : `${lc.duration_minutes} mins`}
              </p>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">Storage Location</p>
              <p className="text-xs font-bold text-emerald-700 mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Cloudflare R2 Storage
              </p>
            </div>
          </div>

          {lc.description && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 mb-1">Description</p>
              <p className="text-xs text-slate-700 leading-relaxed">{lc.description}</p>
            </div>
          )}
        </div>

        {/* Right Info Box */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Quick Actions</h3>
          <div className="space-y-2.5">
            <Link
              href="/dashboard/live-classes"
              className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs"
            >
              <Video className="w-4 h-4" />
              <span>Browse All Live Classes</span>
            </Link>

            <Link
              href="/dashboard/skills"
              className="w-full inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl text-xs font-semibold transition-all border border-slate-200"
            >
              <span>Back to My Courses</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
