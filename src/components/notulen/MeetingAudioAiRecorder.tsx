"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  UploadCloud,
  FileAudio,
  Sparkles,
  RefreshCw,
  Volume2,
  CheckCircle2,
  AlertCircle,
  FileText,
  Key,
  Camera,
  Image as ImageIcon,
  Scan,
  Trash2,
  Eye,
  Loader2,
  Zap,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface MeetingAudioAiRecorderProps {
  onGenerated: (data: any) => void;
  defaultLeaderName?: string;
  defaultNotulisName?: string;
}

export default function MeetingAudioAiRecorder({
  onGenerated,
  defaultLeaderName,
  defaultNotulisName,
}: MeetingAudioAiRecorderProps) {
  // Tabs: 'mic' | 'upload' | 'transcript'
  const [activeTab, setActiveTab] = useState<"mic" | "upload" | "transcript">("mic");
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Recording State
  const [recordingStatus, setRecordingStatus] = useState<
    "idle" | "recording" | "paused" | "stopped"
  >("idle");
  const [recordDuration, setRecordDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [pastedTranscript, setPastedTranscript] = useState("");

  // Upload Audio State
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedAudioUrl, setUploadedAudioUrl] = useState<string | null>(null);

  // Upload Photo / OCR State
  const [uploadedImage, setUploadedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [isOcrScanning, setIsOcrScanning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "scanning" | "success" | "ready">("idle");

  // AI & Processing State
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState<string>("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<string | null>(null);

  // Gemini API Key (stored in localStorage)
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState("");

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const shouldRecognizeRef = useRef<boolean>(false);
  const committedTranscriptRef = useRef<string>("");
  const interimTranscriptRef = useRef<string>("");
  const lastFinalizedIndexRef = useRef<number>(-1);
  const lastSpeechActivityRef = useRef<number>(0);
  const srRestartTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const srWatchdogIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const wakeLockRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [speechStatus, setSpeechStatus] = useState<
    "idle" | "listening" | "reconnecting" | "unsupported" | "error"
  >("idle");
  const [speechStatusNote, setSpeechStatusNote] = useState<string>("");

  // Load custom Gemini API key from localStorage on mount
  useEffect(() => {
    try {
      const savedKey = localStorage.getItem("sigap_gemini_api_key");
      if (savedKey && savedKey.trim().length > 10) {
        setGeminiApiKey(savedKey.trim());
      }
    } catch (e) {
      // ignore
    }
  }, []);

  const saveCustomApiKey = (key: string) => {
    setGeminiApiKey(key);
    try {
      if (key.trim()) {
        localStorage.setItem("sigap_gemini_api_key", key.trim());
      } else {
        localStorage.removeItem("sigap_gemini_api_key");
      }
    } catch (e) {
      // ignore
    }
    setShowApiKeyModal(false);
  };

  // Timer formatter (00:00)
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Convert Blob or File to Base64
  const fileToBase64 = (fileOrBlob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result);
      };
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(fileOrBlob);
    });
  };

  const foldInterimToCommitted = () => {
    const interim = interimTranscriptRef.current.trim();
    if (interim) {
      committedTranscriptRef.current = [committedTranscriptRef.current.trim(), interim]
        .filter(Boolean)
        .join(" ");
      interimTranscriptRef.current = "";
      setLiveTranscript(committedTranscriptRef.current);
    }
  };

  const stopSpeechRecognitionEngine = () => {
    if (srRestartTimeoutRef.current) {
      clearTimeout(srRestartTimeoutRef.current);
      srRestartTimeoutRef.current = null;
    }
    if (srWatchdogIntervalRef.current) {
      clearInterval(srWatchdogIntervalRef.current);
      srWatchdogIntervalRef.current = null;
    }
    if (speechRecognitionRef.current) {
      const activeRecognition = speechRecognitionRef.current;
      speechRecognitionRef.current = null;
      try {
        activeRecognition.onend = null;
        activeRecognition.onerror = null;
        activeRecognition.onresult = null;
        activeRecognition.stop();
      } catch (e) {
        // ignore
      }
    }
    foldInterimToCommitted();
  };

  const requestWakeLock = async () => {
    try {
      const nav = navigator as any;
      if (nav?.wakeLock?.request && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // Ignore if browser/OS denies WakeLock
    }
  };

  const releaseWakeLock = async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    }
  };

  const startSpeechRecognitionEngine = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechStatus("unsupported");
      setSpeechStatusNote(
        "Browser ini tidak mendukung transkrip langsung, tetapi audio rapat tetap direkam."
      );
      return;
    }

    // Clear previous instance cleanly without clearing shouldRecognizeRef
    if (srRestartTimeoutRef.current) {
      clearTimeout(srRestartTimeoutRef.current);
      srRestartTimeoutRef.current = null;
    }
    if (speechRecognitionRef.current) {
      const prev = speechRecognitionRef.current;
      speechRecognitionRef.current = null;
      try {
        prev.onend = null;
        prev.onerror = null;
        prev.onresult = null;
        prev.abort();
      } catch {
        // ignore
      }
    }

    let restartDelayMs = 300;
    lastFinalizedIndexRef.current = -1;
    lastSpeechActivityRef.current = Date.now();

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "id-ID";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (!shouldRecognizeRef.current) return;
        setSpeechStatus("listening");
        setSpeechStatusNote("");
        lastSpeechActivityRef.current = Date.now();
      };

      recognition.onresult = (event: any) => {
        lastSpeechActivityRef.current = Date.now();
        setSpeechStatus("listening");
        setSpeechStatusNote("");

        let newlyFinalized = "";
        let currentInterim = "";
        const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;

        for (let i = startIdx; i < event.results.length; i++) {
          const result = event.results[i];
          const chunk = result?.[0]?.transcript?.trim() || "";
          if (!chunk) continue;

          if (result.isFinal) {
            if (i > lastFinalizedIndexRef.current) {
              newlyFinalized += (newlyFinalized ? " " : "") + chunk;
              lastFinalizedIndexRef.current = i;
            }
          } else {
            currentInterim += (currentInterim ? " " : "") + chunk;
          }
        }

        if (newlyFinalized) {
          committedTranscriptRef.current = [
            committedTranscriptRef.current.trim(),
            newlyFinalized,
          ]
            .filter(Boolean)
            .join(" ");
        }
        interimTranscriptRef.current = currentInterim;

        const combined = [
          committedTranscriptRef.current.trim(),
          interimTranscriptRef.current.trim(),
        ]
          .filter(Boolean)
          .join(" ");
        setLiveTranscript(combined);
      };

      recognition.onerror = (err: any) => {
        const code = err?.error || "";
        console.warn("Speech recognition event:", code, err);

        if (
          code === "not-allowed" ||
          code === "service-not-allowed" ||
          code === "audio-capture"
        ) {
          shouldRecognizeRef.current = false;
          setSpeechStatus("error");
          setSpeechStatusNote(
            "Layanan transkrip teks terblokir/terputus, namun audio rapat tetap direkam."
          );
        } else if (code === "network") {
          restartDelayMs = 1500;
          if (shouldRecognizeRef.current) {
            setSpeechStatus("reconnecting");
            setSpeechStatusNote("Koneksi transkrip sempat terputus, menyambung ulang...");
          }
        }
        // "no-speech" and "aborted" are normal pauses/restarts — let onend auto-reconnect
      };

      recognition.onend = () => {
        if (speechRecognitionRef.current === recognition) {
          speechRecognitionRef.current = null;
        }
        foldInterimToCommitted();

        if (shouldRecognizeRef.current) {
          setSpeechStatus("reconnecting");
          srRestartTimeoutRef.current = setTimeout(() => {
            if (shouldRecognizeRef.current) {
              startSpeechRecognitionEngine();
            }
          }, restartDelayMs);
        }
      };

      recognition.start();
      speechRecognitionRef.current = recognition;
    } catch (srErr) {
      console.warn("Speech recognition failed to start:", srErr);
      if (shouldRecognizeRef.current) {
        setSpeechStatus("reconnecting");
        srRestartTimeoutRef.current = setTimeout(() => {
          if (shouldRecognizeRef.current) {
            startSpeechRecognitionEngine();
          }
        }, 1200);
      }
    }

    // Watchdog: recover automatically if browser SpeechRecognition hangs silently without onend
    if (!srWatchdogIntervalRef.current) {
      srWatchdogIntervalRef.current = setInterval(() => {
        if (!shouldRecognizeRef.current) return;
        const idleMs = Date.now() - lastSpeechActivityRef.current;
        if (idleMs > 45000) {
          lastSpeechActivityRef.current = Date.now();
          setSpeechStatus("reconnecting");
          setSpeechStatusNote("Menyegarkan pendeteksi suara otomatis...");
          if (speechRecognitionRef.current) {
            try {
              speechRecognitionRef.current.abort();
            } catch {
              startSpeechRecognitionEngine();
            }
          } else {
            startSpeechRecognitionEngine();
          }
        }
      }, 10000);
    }
  };

  const manualRestartSpeechRecognition = () => {
    if (recordingStatus !== "recording") return;
    shouldRecognizeRef.current = true;
    setSpeechStatus("reconnecting");
    setSpeechStatusNote("Menyambung ulang transkrip suara...");
    foldInterimToCommitted();
    startSpeechRecognitionEngine();
  };

  // Cleanup active mic, speech recognizer, timers, and wake lock on unmount
  useEffect(() => {
    return () => {
      shouldRecognizeRef.current = false;
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      stopSpeechRecognitionEngine();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      releaseWakeLock();
    };
  }, []);

  // 1. START LIVE RECORDING
  const startRecording = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      committedTranscriptRef.current = "";
      interimTranscriptRef.current = "";
      setLiveTranscript("");

      // Prefer compact speech bitrate so long meetings stay lightweight
      let mediaRecorder: MediaRecorder;
      try {
        const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : undefined;
        mediaRecorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      } catch {
        mediaRecorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: mediaRecorder.mimeType || "audio/webm",
        });
        setAudioBlob(audioBlob);
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);

        // Stop all audio tracks
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      };

      mediaRecorder.start(1000); // chunk every 1 second
      setRecordingStatus("recording");
      setRecordDuration(0);
      requestWakeLock();

      // Start duration timer
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        setRecordDuration((prev) => prev + 1);
      }, 1000);

      // Start auto-reconnecting Web Speech API for continuous Indonesian Live Transcript
      shouldRecognizeRef.current = true;
      startSpeechRecognitionEngine();
    } catch (err: any) {
      console.error("Microphone access error:", err);
      setErrorMessage(
        "Izin mikrofon ditolak atau mikrofon tidak terdeteksi. Pastikan mikrofon diizinkan di browser."
      );
    }
  };

  // 2. PAUSE / RESUME RECORDING
  const pauseRecording = () => {
    if (mediaRecorderRef.current && recordingStatus === "recording") {
      mediaRecorderRef.current.pause();
      setRecordingStatus("paused");
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      shouldRecognizeRef.current = false;
      stopSpeechRecognitionEngine();
      setSpeechStatus("idle");
      setSpeechStatusNote("Rekaman dijeda.");
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && recordingStatus === "paused") {
      mediaRecorderRef.current.resume();
      setRecordingStatus("recording");
      timerIntervalRef.current = setInterval(() => {
        setRecordDuration((prev) => prev + 1);
      }, 1000);
      shouldRecognizeRef.current = true;
      startSpeechRecognitionEngine();
    }
  };

  // 3. STOP RECORDING
  const stopRecording = () => {
    if (mediaRecorderRef.current && recordingStatus !== "idle") {
      shouldRecognizeRef.current = false;
      stopSpeechRecognitionEngine();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      try {
        if (mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      setRecordingStatus("stopped");
      setSpeechStatus("idle");
      setSpeechStatusNote("");
      releaseWakeLock();
    }
  };

  // 4. RESET RECORDING
  const resetRecording = () => {
    shouldRecognizeRef.current = false;
    stopSpeechRecognitionEngine();
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    releaseWakeLock();
    committedTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setRecordingStatus("idle");
    setSpeechStatus("idle");
    setSpeechStatusNote("");
    setRecordDuration(0);
    setAudioBlob(null);
    setAudioUrl(null);
    setLiveTranscript("");
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  // 5. HANDLE AUDIO FILE UPLOAD
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      const url = URL.createObjectURL(file);
      setUploadedAudioUrl(url);
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  };

  // 6. HANDLE PAPER NOTE PHOTO UPLOAD / CAMERA OCR
  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedImage(file);
      const url = URL.createObjectURL(file);
      setImagePreviewUrl(url);
      setErrorMessage(null);
      setSuccessMessage(null);
      setOcrStatus("scanning");

      // Give immediate feedback in textarea so user never sees a blank box
      setPastedTranscript(
        `[Foto Catatan Rapat Terlampir: ${file.name}]\nSedang memproses dan membaca teks dari lembaran kertas...`
      );

      try {
        const b64 = await fileToBase64(file);
        setImageBase64(b64);
        triggerOcrExtraction(b64, file.type || "image/jpeg", file.name);
      } catch (err) {
        console.warn("Image base64 conversion failed:", err);
        setOcrStatus("ready");
      }
    }
  };

  const triggerOcrExtraction = async (b64: string, mime: string, fileName?: string) => {
    setIsOcrScanning(true);
    setOcrStatus("scanning");
    setErrorMessage(null);

    // If no Gemini API Key is set, handwriting OCR cannot be performed by serverless Tesseract
    if (!geminiApiKey.trim()) {
      setIsOcrScanning(false);
      setOcrStatus("ready");
      setPastedTranscript(
        `[Foto Catatan Terlampir: ${fileName || "img-catatan.jpg"}]\n` +
        `⚠️ Catatan tulisan tangan di atas kertas memerlukan Google Gemini Vision AI agar teksnya dapat terbaca otomatis secara presisi.\n\n` +
        `Cara Mengaktifkan:\n` +
        `1. Klik tombol 'Set API Key (Opsional)' di kanan atas dan masukkan API Key Google Gemini gratis dari Google AI Studio (aistudio.google.com).\n` +
        `2. Atau Anda dapat langsung mengetik/mengedit poin-poin catatan di kotak ini (atau klik tombol contoh MGMP & MKKS di bawah), lalu klik 'Generate Notulensi Rapat Otomatis dengan AI'.`
      );
      setErrorMessage(
        "Kunci Google Gemini API belum diisi. Foto tulisan tangan di atas kertas membutuhkan Gemini Vision AI untuk membaca otomatis. Silakan klik 'Set API Key' di atas atau ketik ringkasan di kotak catatan."
      );
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9500); // 9.5s timeout for Gemini Vision

    try {
      const res = await fetch("/api/notulen/generate-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action: "ocr_only",
          imageBase64: b64,
          mimeType: mime,
          geminiApiKey: geminiApiKey.trim() || undefined,
        }),
      });

      clearTimeout(timeoutId);
      const data = await res.json();
      if (data.success && data.text && data.text.trim().length > 15 && !data.text.includes("Foto lembar catatan rapat berhasil")) {
        setPastedTranscript(data.text.trim());
        setOcrStatus("success");
        setSuccessMessage(
          `Foto tulisan tangan berhasil dibaca (${data.engine || "Google Gemini Vision"})! Klik tombol 'Generate Notulensi Rapat Otomatis dengan AI' di bawah untuk menyusun dokumen resmi.`
        );
      } else {
        setPastedTranscript(
          `[Foto Catatan Rapat Terlampir: ${fileName || "Lembar Catatan Rapat"}]\n` +
          `Silakan ketik atau tempel poin-poin pembahasan di sini, lalu klik 'Generate Notulensi Rapat Otomatis dengan AI'.`
        );
        setOcrStatus("ready");
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      console.warn("OCR trigger timed out or error:", err);
      setPastedTranscript(
        `[Foto Catatan Rapat Terlampir: ${fileName || "Lembar Catatan Rapat"}]\n` +
        `Silakan ketik atau tempel poin-poin pembahasan di sini, lalu klik 'Generate Notulensi Rapat Otomatis dengan AI'.`
      );
      setOcrStatus("ready");
    } finally {
      setIsOcrScanning(false);
    }
  };

  const removeUploadedImage = () => {
    setUploadedImage(null);
    setImagePreviewUrl(null);
    setImageBase64(null);
    setOcrStatus("idle");
    setPastedTranscript("");
  };

  // 7. PROCESS WITH AI (AUDIO, PHOTO OCR, OR TRANSCRIPT)
  const handleGenerateAiNotulen = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    let activeTranscript = "";
    let activeAudioBase64 = "";
    let activeImageBase64 = "";
    let mimeType = "";

    if (activeTab === "mic") {
      activeTranscript = liveTranscript.trim();
      if (audioBlob) {
        try {
          activeAudioBase64 = await fileToBase64(audioBlob);
          mimeType = audioBlob.type || "audio/webm";
        } catch (e) {
          console.warn("Audio base64 conversion failed:", e);
        }
      }
    } else if (activeTab === "upload") {
      if (!uploadedFile) {
        setErrorMessage("Silakan pilih berkas rekaman suara rapat terlebih dahulu.");
        return;
      }
      try {
        activeAudioBase64 = await fileToBase64(uploadedFile);
        mimeType = uploadedFile.type || "audio/mp3";
        activeTranscript = `Berkas audio rekaman: ${uploadedFile.name}`;
      } catch (e) {
        setErrorMessage("Gagal membaca berkas audio yang diunggah.");
        return;
      }
    } else if (activeTab === "transcript") {
      activeTranscript = pastedTranscript.trim();
      if (imageBase64) {
        activeImageBase64 = imageBase64;
        mimeType = uploadedImage?.type || "image/jpeg";
      }
    }

    // Vercel Serverless Request Body Limit (~4.5 MB JSON) guard for long meeting audio
    const MAX_AUDIO_BASE64_CHARS = 3_200_000;
    let omittedLargeAudio = false;
    if (activeAudioBase64.length > MAX_AUDIO_BASE64_CHARS) {
      if (activeTab === "mic" && activeTranscript.length > 15) {
        activeAudioBase64 = "";
        omittedLargeAudio = true;
      } else {
        setErrorMessage(
          "Ukuran file audio melebihi batas unggah server (~2,5 MB). Gunakan hasil transkrip teks berjalan, pecah rekaman menjadi beberapa bagian lebih pendek, atau tempel ringkasan catatan."
        );
        return;
      }
    }

    if (!activeTranscript && !activeAudioBase64 && !activeImageBase64) {
      setErrorMessage(
        "Tidak ada data suara, foto catatan kertas, atau transkrip yang dapat diproses. Rekam suara, foto catatan kertas rapat, atau tempel transkrip percakapan."
      );
      return;
    }

    setIsProcessing(true);
    setProcessingStep(
      activeImageBase64
        ? "Menganalisis foto catatan rapat dan tulisan tangan..."
        : "Menganalisis percakapan rapat..."
    );

    try {
      const stepTimer1 = setTimeout(() => {
        setProcessingStep("Menyusun struktur resmi: Bagian A (Identitas) & Bagian B (Susunan Acara)...");
      }, 1500);

      const stepTimer2 = setTimeout(() => {
        setProcessingStep("Mengekstraksi poin-poin pembahasan rapat dan masukan peserta...");
      }, 3000);

      const stepTimer3 = setTimeout(() => {
        setProcessingStep("Merumuskan tabel keputusan rapat, menentukan PIC dan tenggat waktu (Action Items)...");
      }, 4500);

      const controller = new AbortController();
      const abortTimeout = setTimeout(() => controller.abort(), 45000);

      const response = await fetch("/api/notulen/generate-ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          transcript: activeTranscript,
          audioBase64: activeAudioBase64,
          imageBase64: activeImageBase64,
          mimeType: mimeType,
          geminiApiKey: geminiApiKey.trim() || undefined,
        }),
      });

      clearTimeout(abortTimeout);
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      clearTimeout(stepTimer3);

      const rawText = await response.text();
      let result: any = null;
      try {
        result = JSON.parse(rawText);
      } catch {
        throw new Error(
          response.status === 413
            ? "Ukuran audio terlalu besar untuk dikirim ke server. Gunakan transkrip teks atau pecah rekaman."
            : `Respons server tidak valid (${response.status}). Silakan coba lagi.`
        );
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || "Gagal memproses data dengan AI.");
      }

      setEngineUsed(result.engine || "SIGAP AI Engine");
      setSuccessMessage(
        omittedLargeAudio
          ? "Berhasil! Notulensi disusun otomatis dari transkrip lengkap rapat (rekaman audio berdurasi panjang tetap dapat Anda unduh sebagai arsip)."
          : "Berhasil! Notulensi rapat dinas telah di-generate secara otomatis sesuai format resmi dinas."
      );

      // Invoke parent callback to populate form
      if (onGenerated && result.data) {
        onGenerated(result.data);
      }
    } catch (err: any) {
      console.error("AI Generation error:", err);
      setErrorMessage(err.message || "Terjadi kesalahan saat memproses data rapat dengan AI.");
    } finally {
      setIsProcessing(false);
      setProcessingStep("");
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xs overflow-hidden text-slate-100 mb-6 transition-all">
      {/* Hidden File Inputs for Photo Upload / Camera */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageSelect}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,.pdf"
        onChange={handleImageSelect}
        className="hidden"
      />

      {/* Header Banner */}
      <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white tracking-tight">
                Asisten Notulis AI
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Gemini 3 Flash
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Rekam suara rapat, unggah audio, atau <strong>foto catatan kertas</strong> untuk generate notulensi otomatis.
            </p>
          </div>
        </div>

        {/* Action / Setting Buttons */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setShowApiKeyModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="Konfigurasi Kunci Google Gemini API (Opsional)"
          >
            <Key className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{geminiApiKey ? "API Key: Aktif" : "Set API Key"}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
          >
            {isCollapsed ? (
              <>
                <span>Buka Panel AI</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </>
            ) : (
              <>
                <span>Sembunyikan</span>
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              </>
            )}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {/* Mode Tabs */}
          <div className="px-5 pt-3 border-b border-slate-800 bg-slate-950/20 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("mic")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition ${
                activeTab === "mic"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`}
            >
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              <span>1. Rekam Suara (Mic)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("upload")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition ${
                activeTab === "upload"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5 text-teal-400" />
              <span>2. Unggah File Audio</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("transcript")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition ${
                activeTab === "transcript"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span>3. Foto Catatan Kertas (OCR)</span>
            </button>
          </div>

          {/* Tab Contents */}
          <div className="p-5">
        {/* TAB 1: MIC RECORDER */}
        {activeTab === "mic" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6 p-6 rounded-xl bg-slate-950/40 border border-emerald-500/20">
              {/* Mic Icon & Status */}
              <div className="flex items-center gap-5">
                <div
                  className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all ${
                    recordingStatus === "recording"
                      ? "bg-rose-500 shadow-xl shadow-rose-500/40 animate-pulse"
                      : recordingStatus === "paused"
                      ? "bg-amber-500 shadow-lg shadow-amber-500/30"
                      : recordingStatus === "stopped"
                      ? "bg-emerald-600 shadow-lg shadow-emerald-600/30"
                      : "bg-slate-800 border-2 border-slate-700"
                  }`}
                >
                  {recordingStatus === "recording" && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-4 w-4 bg-rose-500"></span>
                    </span>
                  )}
                  <Mic
                    className={`w-9 h-9 ${
                      recordingStatus === "idle" ? "text-slate-400" : "text-white"
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                        recordingStatus === "recording"
                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse"
                          : recordingStatus === "paused"
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          : recordingStatus === "stopped"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {recordingStatus === "recording"
                        ? "● Merekam Rapat..."
                        : recordingStatus === "paused"
                        ? "❚❚ Dijeda"
                        : recordingStatus === "stopped"
                        ? "✓ Rekaman Selesai"
                        : "Mikrofon Siap"}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      Bahasa: Indonesia (id-ID)
                    </span>
                  </div>

                  <div className="text-3xl font-extrabold font-mono mt-1 text-white tracking-wider">
                    {formatTimer(recordDuration)}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {recordingStatus === "recording"
                      ? "Letakkan perangkat di meja rapat. Suara percakapan sedang direkam..."
                      : recordingStatus === "stopped"
                      ? "Audio rekaman siap dianalisis dan disusun menjadi notulen resmi."
                      : "Klik tombol Mulai Rekam saat rapat dimulai."}
                  </p>
                </div>
              </div>

              {/* Recorder Controls */}
              <div className="flex flex-wrap items-center gap-3">
                {recordingStatus === "idle" && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/30 transition transform hover:-translate-y-0.5"
                  >
                    <Mic className="w-5 h-5" />
                    <span>Mulai Rekam Rapat</span>
                  </button>
                )}

                {recordingStatus === "recording" && (
                  <>
                    <button
                      type="button"
                      onClick={pauseRecording}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-semibold text-xs transition"
                    >
                      <Pause className="w-4 h-4" />
                      <span>Jeda (Pause)</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Selesai & Proses</span>
                    </button>
                  </>
                )}

                {recordingStatus === "paused" && (
                  <>
                    <button
                      type="button"
                      onClick={resumeRecording}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-semibold text-xs transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Lanjutkan Rekam</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Selesai & Proses</span>
                    </button>
                  </>
                )}

                {recordingStatus === "stopped" && (
                  <button
                    type="button"
                    onClick={resetRecording}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Rekam Ulang</span>
                  </button>
                )}
              </div>
            </div>

            {/* Audio Playback if Stopped */}
            {audioUrl && (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-emerald-500/20 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Volume2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-xs font-semibold text-emerald-200">
                    Putar Ulang Hasil Rekaman Rapat:
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
                  <audio controls src={audioUrl} className="w-full md:w-80 h-9" />
                  <a
                    href={audioUrl}
                    download={`rekaman-rapat-${new Date().toISOString().slice(0, 10)}.webm`}
                    className="shrink-0 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition"
                  >
                    Unduh Audio
                  </a>
                </div>
              </div>
            )}

            {/* Live Streaming Speech Transcription Box */}
            <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-300">
                    Transkrip Suara Berjalan (Realtime Speech-to-Text):
                  </span>
                  {recordingStatus === "recording" && speechStatus === "listening" && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Aktif Mendengarkan (Auto-Sambung)
                    </span>
                  )}
                  {recordingStatus === "recording" && speechStatus === "reconnecting" && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                      Menyambung Ulang...
                    </span>
                  )}
                  {speechStatus === "error" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      Transkrip Terhenti (Audio Tetap Direkam)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {recordingStatus === "recording" && (
                    <button
                      type="button"
                      onClick={manualRestartSpeechRecognition}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-medium transition cursor-pointer"
                      title="Segarkan ulang pendeteksi suara jika transkrip terasa melambat"
                    >
                      <RefreshCw className="w-3 h-3 text-emerald-400" />
                      <span>Sambung Ulang Mic Teks</span>
                    </button>
                  )}
                  {liveTranscript.trim() && (
                    <span className="text-[11px] text-emerald-400 font-mono">
                      {liveTranscript.trim().split(/\s+/).length} kata terdeteksi
                    </span>
                  )}
                </div>
              </div>
              {speechStatusNote && (
                <p className="text-[11px] text-amber-300/90 mb-2">{speechStatusNote}</p>
              )}
              <textarea
                value={liveTranscript}
                onChange={(e) => {
                  const val = e.target.value;
                  committedTranscriptRef.current = val;
                  interimTranscriptRef.current = "";
                  setLiveTranscript(val);
                }}
                placeholder={
                  recordingStatus === "recording"
                    ? "Mendengarkan percakapan rapat... Kata-kata yang diucapkan akan langsung muncul di sini secara otomatis."
                    : "Transkrip percakapan rapat akan otomatis tampil di sini saat merekam, atau Anda bisa mengetik/mengedit catatan tambahan di sini..."
                }
                rows={5}
                className="w-full text-xs font-mono bg-slate-900/80 border border-slate-700/60 rounded-lg p-3 text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>
          </div>
        )}

        {/* TAB 2: AUDIO FILE UPLOAD */}
        {activeTab === "upload" && (
          <div className="space-y-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-emerald-500/30 hover:border-emerald-400/60 rounded-2xl p-8 text-center cursor-pointer bg-slate-950/30 hover:bg-slate-950/50 transition flex flex-col items-center justify-center gap-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.webm"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-400/30 flex items-center justify-center text-teal-400">
                <FileAudio className="w-7 h-7" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">
                  {uploadedFile
                    ? uploadedFile.name
                    : "Pilih atau Drag & Drop Berkas Rekaman Audio Rapat"}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Format yang didukung: MP3, M4A (Voice Note HP), WAV, AAC, WEBM, OGG (Maks. 25 MB)
                </p>
              </div>
              {uploadedFile && (
                <div className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-400/30">
                  Ukuran Berkas: {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
                </div>
              )}
            </div>

            {uploadedAudioUrl && (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-emerald-500/20 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Volume2 className="w-5 h-5 text-teal-400" />
                  <span className="text-xs font-semibold text-teal-200">
                    Putar Berkas Audio yang Diunggah:
                  </span>
                </div>
                <audio controls src={uploadedAudioUrl} className="w-full md:w-96 h-9" />
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PHOTO OF PAPER NOTE (OCR) & PASTED NOTES */}
        {activeTab === "transcript" && (
          <div className="space-y-4">
            {/* PAPER NOTE OCR UPLOAD CARD */}
            <div className="p-4 rounded-2xl bg-slate-950/60 border border-amber-500/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      Foto Catatan Rapat di Kertas / Buku Notulen (AI OCR)
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Foto tulisan tangan atau catatan di kertas. AI akan otomatis membaca teksnya.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow-md shadow-amber-500/20"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Ambil Foto (Kamera HP)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-teal-400" />
                    <span>Pilih Galeri / File</span>
                  </button>
                </div>
              </div>

              {/* Photo Preview if Selected */}
              {imagePreviewUrl && (
                <div className="mt-3 p-3 rounded-xl bg-slate-900/80 border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={imagePreviewUrl}
                      alt="Foto Catatan Rapat"
                      className="w-16 h-16 object-cover rounded-lg border border-slate-600"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-200">
                        {uploadedImage?.name || "Foto Catatan Rapat"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {uploadedImage ? `${(uploadedImage.size / 1024).toFixed(1)} KB` : "Gambar Siap"}
                      </p>
                      {ocrStatus === "scanning" && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-400 mt-1 font-medium animate-pulse">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Membaca teks dari foto catatan kertas...</span>
                        </div>
                      )}
                      {ocrStatus === "success" && (
                        <div className="flex items-center gap-1 text-[11px] text-emerald-400 mt-1 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Teks berhasil diekstrak ke dalam kotak catatan di bawah</span>
                        </div>
                      )}
                      {(ocrStatus === "ready" || (ocrStatus === "idle" && !isOcrScanning)) && (
                        <div className="flex items-center gap-1 text-[11px] text-teal-300 mt-1 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                          <span>Foto catatan siap diproses! Klik tombol 'Generate Notulensi' di bawah</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {imageBase64 && !isOcrScanning && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerOcrExtraction(imageBase64, uploadedImage?.type || "image/jpeg")
                        }
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 transition"
                      >
                        <Scan className="w-3.5 h-3.5" />
                        <span>Pindai Ulang OCR</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={removeUploadedImage}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition"
                      title="Hapus Foto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* TEXTAREA FOR OCR RESULTS OR MANUAL NOTES */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-400" />
                  <span>
                    Hasil Ekstraksi OCR / Tempel Catatan Percakapan Rapat:
                  </span>
                </label>
                <span className="text-[11px] text-slate-400">
                  Bisa diedit atau ditambah poin sebelum di-generate
                </span>
              </div>
              <textarea
                value={pastedTranscript}
                onChange={(e) => setPastedTranscript(e.target.value)}
                placeholder="Hasil pembacaan foto catatan di kertas akan muncul di sini secara otomatis. Anda juga dapat menempelkan catatan kasar atau hasil transkrip rekaman suara di sini..."
                rows={6}
                className="w-full text-xs font-sans bg-slate-950/80 border border-slate-700/60 rounded-xl p-4 text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>
          </div>
        )}

        {/* Status Alerts */}
        {errorMessage && (
          <div className="mt-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div>{errorMessage}</div>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
            <div>
              <p className="font-semibold">{successMessage}</p>
              {engineUsed && (
                <p className="text-[11px] text-emerald-400/80 mt-0.5">
                  Diproses oleh: {engineUsed}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Generate Button */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Otomatis mengisi Identitas, Susunan Acara, Pembahasan & Tabel Tindak Lanjut</span>
          </div>

          <button
            type="button"
            onClick={handleGenerateAiNotulen}
            disabled={isProcessing}
            className={`w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition ${
              isProcessing
                ? "bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-700"
                : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40"
            }`}
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{processingStep || "Sedang Memproses AI..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Notulensi Rapat Otomatis dengan AI</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  )}

      {/* Modal Settings Gemini API Key (Optional) */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Key className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold">Kunci Google Gemini API (Opsional)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="text-slate-400 hover:text-white text-xs"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                SIGAP-SMK sudah memiliki engine AI bawaan untuk memproses rapat. Namun, jika Anda memiliki <strong>Google Gemini API Key gratis</strong> dari{" "}
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 underline"
                >
                  Google AI Studio
                </a>
                , Anda dapat memasukkannya di sini untuk kemampuan penalaran tingkat lanjut.
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Gemini API Key:
                </label>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full text-xs font-mono bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white focus:outline-none focus:ring-1 focus:ring-emerald-400"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Kunci ini disimpan secara aman di browser lokal Anda (Local Storage).
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => saveCustomApiKey("")}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
              >
                Hapus Kunci
              </button>
              <button
                type="button"
                onClick={() => saveCustomApiKey(geminiApiKey)}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950"
              >
                Simpan Konfigurasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
