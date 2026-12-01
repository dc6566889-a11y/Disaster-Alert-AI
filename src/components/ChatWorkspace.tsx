import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Mic,
  MicOff,
  Send,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  EMERGENCY_TOPICS,
  type ChatMessage,
  type LanguageMode,
} from '../utils/disasterLogic';
import { formatImageSizeLabel, type AttachedPhoto } from '../utils/imageLogic';
import { extractRememberDirective } from '../utils/memoryLogic';
import type { SmartFollowUpPrompt } from '../utils/weatherLogic';
import { AudioEqualizer } from './AudioEqualizer';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSendMessage: (overrideQuestion?: string) => void;
  onClearChat: () => void;
  onSpeakMessage: (text: string) => void;
  onUseOfflineFallback: () => void;
  language: LanguageMode;
  onLanguageChange: (lang: LanguageMode) => void;
  isSending: boolean;
  errorBanner: string | null;
  lastFailedQuestion: string | null;
  copiedMessageId: string | null;
  onCopyMessage: (id: string, text: string) => void;
  onSwitchToLive: () => void;
  onStartLiveMode: () => void;
  smartFollowUps: SmartFollowUpPrompt[];
  onRememberText?: (text: string) => void;
  isMemorySaved?: (text: string) => boolean;
  memoryNotice?: string | null;
  onRequestSongUpload?: (trackId?: string) => void;
  onConnectYouTubeForSong?: (songQuery?: string) => void;
  isSigningIn?: boolean;
  attachedPhoto: AttachedPhoto | null;
  onAttachPhoto: (file: File) => void;
  onRemoveAttachedPhoto: () => void;
  isPreparingPhoto?: boolean;
}

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
];

export function ChatWorkspace({
  messages,
  inputValue,
  onInputChange,
  onSendMessage,
  onClearChat,
  onSpeakMessage,
  onUseOfflineFallback,
  language,
  onLanguageChange,
  isSending,
  errorBanner,
  lastFailedQuestion,
  copiedMessageId,
  onCopyMessage,
  onSwitchToLive,
  onStartLiveMode,
  smartFollowUps,
  onRememberText,
  isMemorySaved,
  memoryNotice,
  onRequestSongUpload,
  onConnectYouTubeForSong,
  isSigningIn = false,
  attachedPhoto,
  onAttachPhoto,
  onRemoveAttachedPhoto,
  isPreparingPhoto = false,
}: ChatWorkspaceProps) {
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const [isDictating, setIsDictating] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  const hasSpeechRecognition =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
    );

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup error
      }
    };
  }, []);

  useEffect(() => {
    if (messages.length <= 1 && !isSending) return;
    const container = feedContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages.length, isSending]);

  const toggleDictation = () => {
    if (!hasSpeechRecognition) return;
    if (isDictating) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop error
      }
      setIsDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = language === 'english' ? 'en-IN' : 'hi-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        onInputChange(inputValue ? `${inputValue.trim()} ${transcript}` : transcript);
      }
    };
    recognition.onerror = () => setIsDictating(false);
    recognition.onend = () => setIsDictating(false);

    recognitionRef.current = recognition;
    setIsDictating(true);
    recognition.start();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSendMessage();
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onAttachPhoto(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          onAttachPhoto(file);
          return;
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (!isDragActive) setIsDragActive(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragActive(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    setIsDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      e.preventDefault();
      onAttachPhoto(file);
    }
  };

  return (
    <section
      id="assistant"
      aria-label="Disaster Emergency Assistant"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`jarvis-panel flex flex-col rounded-xl p-4 transition-colors sm:p-6 ${
        isDragActive ? 'ring-2 ring-cyan-400 bg-cyan-950/30' : ''
      }`}
    >
      {/* Workspace Toolbar: Mode Switch, Language Switcher & Clear Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/20 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Assistant interaction mode"
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-[#040B18] p-1"
          >
            <button
              type="button"
              aria-pressed={true}
              className="min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-cyan-400 px-3 py-1 text-xs font-bold text-slate-950"
            >
              Text Chat
            </button>
            <button
              type="button"
              onClick={onSwitchToLive}
              aria-pressed={false}
              className="min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold text-slate-300 transition-colors hover:bg-cyan-500/15 hover:text-cyan-200"
            >
              Live Voice
            </button>
          </div>

          <div
            role="group"
            aria-label="Response language preference"
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-[#040B18] p-1"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onLanguageChange(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-400 ${
                    active
                      ? 'border border-cyan-400/40 bg-cyan-500/25 text-cyan-200'
                      : 'text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartLiveMode}
            className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.28)] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>START LIVE MODE</span>
          </button>

          <button
            type="button"
            onClick={onClearChat}
            title="Clear chat transcript (saved memories stay remembered)"
            className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/25 bg-[#040B18] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-300/60 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New session</span>
          </button>
        </div>
      </div>

      {/* Quick Emergency Topic Buttons */}
      <div className="py-3">
        <p className="mb-2 text-xs font-medium text-slate-400">
          Quick emergency guidance
        </p>
        <div className="flex flex-wrap gap-1.5">
          {EMERGENCY_TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              disabled={isSending}
              onClick={() => onSendMessage(topic.prompt)}
              className="min-h-[36px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border border-cyan-400/25 bg-cyan-950/35 px-2.5 py-1 text-xs font-medium text-cyan-100 transition-all duration-150 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-cyan-900/45 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:opacity-50"
            >
              {topic.label}
            </button>
          ))}
        </div>
      </div>

      {/* Message Feed */}
      <div
        id="messages"
        ref={feedContainerRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation transcript"
        className="h-[300px] space-y-3 overflow-y-auto rounded-lg border border-cyan-400/20 bg-[#040B18]/90 p-4 sm:h-[310px]"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const isCopied = copiedMessageId === msg.id;
          const rememberTarget = isUser
            ? extractRememberDirective(msg.text).fact ?? msg.text
            : msg.text;
          const alreadyRemembered = Boolean(isUser && isMemorySaved?.(rememberTarget));

          return (
            <article
              key={msg.id}
              className={`animate-fade-slide-up rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                isUser
                  ? 'ml-auto max-w-[85%] border border-cyan-400/40 bg-gradient-to-br from-cyan-500/25 to-sky-600/25 text-cyan-50'
                  : 'mr-auto max-w-[92%] border border-cyan-400/20 bg-[#0A1830]/95 text-slate-100'
              }`}
            >
              <div
                className={`mb-1.5 flex items-center justify-between gap-4 text-xs ${
                  isUser ? 'text-cyan-200' : 'text-slate-400'
                }`}
              >
                <span>
                  {isUser
                    ? 'You'
                    : msg.source === 'offline'
                      ? 'Iconic AI · Offline Protocol'
                      : 'Iconic AI'}
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{msg.timestamp}</span>
                </span>

                {isUser && onRememberText && (
                  <button
                    type="button"
                    onClick={() => onRememberText(rememberTarget)}
                    disabled={alreadyRemembered}
                    aria-label={
                      alreadyRemembered
                        ? `Already remembered message from ${msg.timestamp}`
                        : `Remember message from ${msg.timestamp}`
                    }
                    className={`inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      alreadyRemembered
                        ? 'cursor-default text-emerald-300'
                        : 'text-cyan-300 hover:bg-cyan-400/15 hover:text-white'
                    }`}
                  >
                    {alreadyRemembered ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remember</span>
                      </>
                    )}
                  </button>
                )}

                {!isUser && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg.text)}
                      aria-label={`Read aloud reply from ${msg.timestamp}`}
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-950/60 hover:text-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyMessage(msg.id, msg.text)}
                      aria-label={`Copy reply from ${msg.timestamp}`}
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800/70 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {(msg.imagePreviewUrl || msg.imageName) && (
                <div className="mb-2.5">
                  {msg.imagePreviewUrl ? (
                    <img
                      src={msg.imagePreviewUrl}
                      alt={msg.imageName || 'Attached photo'}
                      className="max-h-52 w-auto rounded-lg border border-cyan-400/35 object-contain shadow-md"
                    />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/30 bg-cyan-950/50 px-2.5 py-1 text-xs font-medium text-cyan-200">
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Photo attached: {msg.imageName}</span>
                    </span>
                  )}
                </div>
              )}

              <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                {msg.text}
              </div>

              {!isUser && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-cyan-400/15 pt-2">
                  <span className="text-[11px] font-medium text-slate-400">Sources:</span>
                  {msg.sources.map((src, idx) => (
                    <a
                      key={`${src.uri}-${idx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-[230px] items-center gap-1 rounded border border-cyan-400/25 bg-[#040B18]/90 px-2 py-0.5 text-[11px] font-medium text-cyan-300 transition-colors hover:border-cyan-300/60 hover:text-cyan-100"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              )}

              {!isUser && msg.uploadAction && onRequestSongUpload && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRequestSongUpload(msg.uploadAction?.trackId)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload {msg.uploadAction.trackTitle} Audio</span>
                  </button>
                  {onConnectYouTubeForSong && (
                    <GoogleSignInButton
                      onClick={() => onConnectYouTubeForSong(msg.uploadAction?.trackTitle)}
                      disabled={isSigningIn}
                      label={isSigningIn ? 'Connecting...' : 'Or Play via YouTube'}
                      compact
                    />
                  )}
                </div>
              )}

              {!isUser && msg.youtubeAuthAction && onConnectYouTubeForSong && (
                <div className="mt-3">
                  <GoogleSignInButton
                    onClick={() => onConnectYouTubeForSong(msg.youtubeAuthAction?.songQuery)}
                    disabled={isSigningIn}
                    label={isSigningIn ? 'Connecting Google...' : 'Sign in with Google to Play on YouTube'}
                    compact
                  />
                </div>
              )}
            </article>
          );
        })}

        {isSending && (
          <div className="animate-fade-slide-up mr-auto flex max-w-[80%] items-center gap-3 rounded-xl border border-cyan-400/20 bg-[#0A1830]/95 px-4 py-3 text-sm text-slate-200">
            <AudioEqualizer mode="thinking" barCount={4} />
            <span>Analyzing live conditions &amp; preparing safety guidance...</span>
          </div>
        )}
      </div>

      {/* Smart Context-Aware Follow-Up Suggestions */}
      {smartFollowUps.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-400">Smart follow-ups:</span>
          {smartFollowUps.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isSending}
              onClick={() => onSendMessage(item.prompt)}
              className="min-h-[32px] shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-cyan-400/25 bg-cyan-950/35 px-2.5 py-1 text-xs font-medium text-cyan-200 transition-all duration-150 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-cyan-900/45 active:translate-y-0 disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {memoryNotice && (
        <div
          role="status"
          aria-live="polite"
          className="animate-fade-slide-up mt-3 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-950/35 px-3.5 py-2 text-xs font-medium text-emerald-200"
        >
          <BookmarkCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{memoryNotice}</span>
        </div>
      )}

      {/* Transparent API Error Banner with Explicit Offline Recovery */}
      {errorBanner && (
        <div
          role="alert"
          className="animate-fade-slide-up mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/50 bg-red-950/45 px-4 py-3 text-xs text-red-200"
        >
          <span>{errorBanner}</span>
          {lastFailedQuestion && (
            <button
              type="button"
              onClick={onUseOfflineFallback}
              className="min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300"
            >
              Load Offline Safety Protocol
            </button>
          )}
        </div>
      )}

      {/* Attached Photo Preview Strip */}
      {attachedPhoto && (
        <div
          data-testid="attached-photo-preview"
          className="animate-fade-slide-up mt-3 flex items-center justify-between gap-3 rounded-lg border border-cyan-400/40 bg-cyan-950/40 p-2.5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={attachedPhoto.previewUrl}
              alt={attachedPhoto.fileName}
              className="h-12 w-12 shrink-0 rounded-md border border-cyan-400/40 object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-cyan-100">
                {attachedPhoto.fileName}
              </p>
              <p className="text-[11px] text-cyan-300/90">
                {formatImageSizeLabel(attachedPhoto.sizeBytes)} · Ready to recognize — click Send or ask a question
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRemoveAttachedPhoto}
            aria-label="Remove attached photo"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-cyan-400/30 bg-[#040B18] text-slate-300 transition-colors hover:border-red-400/50 hover:text-red-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoFileChange}
          aria-label="Select photo to attach"
          data-testid="photo-file-input"
          className="hidden"
        />
        <label htmlFor="question" className="sr-only">
          Ask an emergency safety question or attach a photo for recognition
        </label>
        <input
          id="question"
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          onPaste={handlePaste}
          placeholder={
            attachedPhoto
              ? 'Photo ke baare mein poochhein ya seedhe Send dabayein...'
              : 'Gomti River, weather, safety, photo ya kisi bhi topic par poochhein...'
          }
          disabled={isSending}
          className="min-h-[46px] flex-1 rounded-lg border border-cyan-400/25 bg-[#040B18] px-4 py-2.5 text-[15px] text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/30 disabled:opacity-60"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={isSending || isPreparingPhoto}
            aria-label="Attach photo for recognition"
            title="Attach photo (JPG, PNG, WebP, GIF)"
            className={`inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              attachedPhoto
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-cyan-400/30 bg-cyan-950/35 text-cyan-100 hover:border-cyan-300/60 hover:bg-cyan-900/45'
            }`}
          >
            <ImagePlus className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span>{isPreparingPhoto ? 'Loading...' : attachedPhoto ? 'Change Photo' : 'Photo'}</span>
          </button>
          {hasSpeechRecognition && (
            <button
              type="button"
              onClick={toggleDictation}
              disabled={isSending}
              aria-label={isDictating ? 'Stop voice dictation' : 'Dictate question by voice'}
              className={`inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                isDictating
                  ? 'border-red-400/60 bg-red-950/60 text-red-200'
                  : 'border-cyan-400/30 bg-cyan-950/35 text-cyan-100 hover:border-cyan-300/60 hover:bg-cyan-900/45'
              }`}
            >
              {isDictating ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              )}
              <span>{isDictating ? 'Listening...' : 'Voice Type'}</span>
            </button>
          )}
          <button
            id="sendBtn"
            type="submit"
            disabled={isSending || isPreparingPhoto || (!inputValue.trim() && !attachedPhoto)}
            className="inline-flex min-h-[46px] flex-1 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-cyan-400 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.25)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{isSending ? 'Analyzing...' : attachedPhoto ? 'Recognize' : 'Send'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
