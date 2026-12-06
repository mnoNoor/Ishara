import { useRef, useState, useEffect, useCallback } from "react";
import Video, { type VideoHandle } from "./Video";
import { transliterate } from "transliteration";
import { DIALECTS } from "../../constants/dialects";
import { apiRequest } from "../../utils/api";
import { hasHand, toPayloadFrame, trimToHands } from "../vision/serialize";

const COUNTDOWN_SECONDS = 3;
const MAX_RECORDING_MS = 8000;
const MIN_FRAMES_WITH_HAND = 8;
const FRAME_COUNT_REFRESH_MS = 250;

export default function SignRecorder() {
  const videoRef = useRef<VideoHandle>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [arabicText, setArabicText] = useState("");
  const [dialect] = useState<(typeof DIALECTS)[number]>("سورية");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  const handleStopRecording = useCallback(() => {
    videoRef.current?.stopRecording();
    setIsRecording(false);
    setFrameCount(videoRef.current?.getFrameCount() ?? 0);
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      videoRef.current?.startRecording();
      setCountdown(null);
      setIsRecording(true);
      return;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    if (!isRecording) return;
    const counter = setInterval(
      () => setFrameCount(videoRef.current?.getFrameCount() ?? 0),
      FRAME_COUNT_REFRESH_MS,
    );
    const limit = setTimeout(handleStopRecording, MAX_RECORDING_MS);
    return () => {
      clearInterval(counter);
      clearTimeout(limit);
    };
  }, [isRecording, handleStopRecording]);

  const handleStartRecording = () => {
    setMessage(null);
    setFrameCount(0);
    setCountdown(COUNTDOWN_SECONDS);
  };

  const handleSave = async () => {
    if (!arabicText.trim()) {
      setMessage({
        text: "الرجاء إدخال النص العربي للإشارة",
        type: "error",
      });
      return;
    }

    const frames = trimToHands(videoRef.current?.getRecordedFrames() ?? []);
    if (frames.filter(hasHand).length < MIN_FRAMES_WITH_HAND) {
      setMessage({
        text: "لم تُرصد يدك بوضوح كافٍ. أعد التسجيل وأبقِ يدك ظاهرة.",
        type: "error",
      });
      return;
    }

    const word = transliterate(arabicText.trim(), {}).toLowerCase();

    const payload = {
      word,
      arabicText: arabicText.trim(),
      dialect,
      landmarksJson: frames.map(toPayloadFrame),
      videoUrl: "",
      category: "general",
      difficulty: "beginner",
    };

    setSaving(true);
    try {
      await apiRequest("/admin/signs/record", {
        method: "POST",
        body: payload,
      });

      setMessage({ text: "تم حفظ الإشارة بنجاح ✅", type: "success" });
      setFrameCount(0);
    } catch (error: unknown) {
      console.error(error);
      setMessage({
        text: error instanceof Error ? error.message : "حدث خطأ أثناء الحفظ",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const busy = isRecording || countdown !== null;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      {message && (
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-60
    px-4 py-3 rounded-lg text-center text-sm font-medium shadow-lg
    animate-in fade-in slide-in-from-top-2 duration-300 ${
      message.type === "success"
        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
        : "bg-red-50 text-red-700 border border-red-200"
    }`}
        >
          {message.text}
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden">
        <div className=" w-full">
          <Video ref={videoRef} mode="record" isActive={isRecording} />
        </div>
        {countdown !== null && countdown > 0 && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 text-7xl font-extrabold text-white">
            {countdown}
          </div>
        )}
        {isRecording && (
          <div className="absolute top-3 left-3 flex items-center gap-2 bg-red-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            جاري التسجيل
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            النص العربي للإشارة
          </label>
          <input
            type="text"
            value={arabicText}
            onChange={(e) => setArabicText(e.target.value)}
            placeholder="مثال: مرحباً"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-right focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition disabled:bg-gray-100"
            dir="rtl"
            disabled={saving}
          />
          <p className="text-xs text-gray-500 mt-1">
            سيتم تحويل النص تلقائياً إلى الاسم الإنجليزي للإشارة (مثلاً: "مرحبا"
            ← "marhaba")
          </p>
        </div>
      </div>

      <div className="flex gap-3 justify-center flex-wrap">
        {!isRecording ? (
          <button
            onClick={handleStartRecording}
            disabled={saving || countdown !== null}
            className="px-6 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 font-medium transition shadow-sm"
          >
            {countdown !== null ? "استعد..." : "بدء التسجيل"}
          </button>
        ) : (
          <button
            onClick={handleStopRecording}
            className="px-6 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium transition shadow-sm"
          >
            إيقاف التسجيل
          </button>
        )}
        <button
          onClick={handleSave}
          disabled={busy || frameCount === 0 || saving}
          className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium transition shadow-sm"
        >
          {saving ? "جاري الحفظ..." : "حفظ الإشارة"}
        </button>
      </div>

      <div className="text-center text-sm text-gray-500">
        {countdown !== null
          ? `سيبدأ التسجيل بعد ${countdown}...`
          : isRecording
            ? `جاري التسجيل... تم تسجيل ${frameCount} إطار`
            : frameCount > 0
              ? `تم تسجيل ${frameCount} إطار. اضغط حفظ لتخزين الإشارة.`
              : "ابدأ التسجيل"}
      </div>
    </div>
  );
}
