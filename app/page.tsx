"use client";

import { useState, useCallback, useRef, useEffect, useId, forwardRef } from "react";
import { runOCR, minutesToScore, type ScreenTimeData } from "@/lib/ocr";

// ─── 타입 ────────────────────────────────────────────────────────────────────

type Screen = "main" | "upload" | "loading" | "result";
type OcrPhase = "scanning" | "analyzing" | "done";

interface AnalysisResult {
  score: number;
  baseScore: number;        // 가산점 전 원점수
  tier: string;
  roast: string;
  emoji: string;
  totalMinutes: number;
  shortFormApp: string | null;
  breakdown: { label: string; value: number; color: string }[];
}

// ─── 5단계 콘텐츠 ─────────────────────────────────────────────────────────────

const TIERS = {
  t1: {
    tier: "갓생러인 척하는 선비 뇌",
    emoji: "🧐",
    color: "#4ade80",
    roasts: [
      "어 대단한데? 근데 왜 이거 하고 있어",
      "갓생 맞음. 근데 솔직히 대화 주제 있긴 해?",
      "스크린타임 이거 자랑하러 온 거야? 안 부럽거든",
    ],
  },
  t2: {
    tier: "살짝 노릇해진 뇌",
    emoji: "🍳",
    color: "#FFE600",
    roasts: [
      "쇼츠 '딱 한 개만 더'가 2시간 된 거 알지?",
      "알고리즘이 슬슬 네 취향 저격하기 시작했어. 도망쳐",
      "유튜브 쇼츠 좀 그만 봐 뇌 녹는다 진짜",
    ],
  },
  t3: {
    tier: "본격적으로 튀겨지는 중",
    emoji: "🍿",
    color: "#FF8C00",
    roasts: [
      "지금 네 뇌에서 팝콘 냄새 남 진짜로",
      "3분짜리 영상이 길게 느껴지기 시작했지? ㅇㅇ 다 됐어",
      "이미 알고리즘 손바닥 위에 있는 거 알지?",
    ],
  },
  t4: {
    tier: "카라멜 팝콘 그 자체",
    emoji: "🔥",
    color: "#FF6B6B",
    roasts: [
      "스마트폰이 신체 일부가 된 걸 축하드립니다",
      "알림 오면 파블로프의 개처럼 반응하는 거 본인도 알잖아",
      "뇌가 카라멜화 됐음. 달콤하지만 건강엔 최악",
    ],
  },
  t5: {
    tier: "형체도 없이 타버린 팝콘",
    emoji: "💀",
    color: "#FF2D78",
    roasts: [
      "뇌 대신 유튜브 알고리즘이 들어앉았어요",
      "의사: 뇌 없어요 / 환자: 틱톡은요? / 의사: 그건 있어요",
      "스마트폰한테 역으로 이용당하는 중인 거 알고는 있음?",
    ],
  },
} as const;

type TierKey = keyof typeof TIERS;

// ─── 결과 생성 ────────────────────────────────────────────────────────────────

function getTierKey(totalMinutes: number): TierKey {
  if (totalMinutes < 180) return "t1";
  if (totalMinutes < 300) return "t2";
  if (totalMinutes < 480) return "t3";
  if (totalMinutes < 660) return "t4";
  return "t5";
}

function buildResult(totalMinutes: number, shortFormApp: string | null): AnalysisResult {
  const tierKey = getTierKey(totalMinutes);
  const { tier, emoji, roasts } = TIERS[tierKey];

  const baseScore = minutesToScore(totalMinutes, false);
  const score = minutesToScore(totalMinutes, !!shortFormApp);
  const roast = roasts[Math.floor(totalMinutes / 23) % roasts.length];

  return {
    score,
    baseScore,
    tier,
    roast,
    emoji,
    totalMinutes,
    shortFormApp,
    breakdown: [
      { label: "짧은 영상 시청", value: Math.min(99, score + 6),  color: "#FF2D78" },
      { label: "SNS 스크롤",    value: Math.min(99, score - 3),  color: "#FF8C00" },
      { label: "알림 확인",     value: Math.min(99, score + 11), color: "#FFE600" },
      { label: "야간 사용",     value: Math.min(99, score - 8),  color: "#FF6B6B" },
    ],
  };
}

// ─── 수동 입력 모달 ───────────────────────────────────────────────────────────

function ManualInputModal({
  onConfirm,
  onRandom,
}: {
  onConfirm: (totalMinutes: number) => void;
  onRandom: () => void;
}) {
  const [hours, setHours] = useState("");
  const [mins, setMins] = useState("");
  const hourId = useId();
  const minId = useId();

  const total = (parseInt(hours) || 0) * 60 + (parseInt(mins) || 0);
  const valid = total > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-md rounded-t-3xl px-6 pt-6 pb-10 screen-enter"
        style={{ background: "#111", border: "1px solid #2a2a2a", borderBottom: "none" }}>

        <div className="w-12 h-1 rounded-full mx-auto mb-6" style={{ background: "#333" }} />

        <div className="mb-6 text-center space-y-1">
          <p className="text-3xl">🔍</p>
          <p className="font-black text-lg">텍스트 인식에 실패했어요</p>
          <p className="text-sm text-gray-400 leading-relaxed">
            총 스크린 타임을 직접 입력해주세요
          </p>
        </div>

        <div className="flex gap-3 mb-2">
          <div className="flex-1">
            <label htmlFor={hourId} className="block text-xs text-gray-500 mb-1.5 ml-1">시간</label>
            <div className="relative">
              <input
                id={hourId}
                type="number"
                inputMode="numeric"
                min={0}
                max={23}
                placeholder="0"
                value={hours}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  setHours(v === "" ? "" : String(Math.min(23, +v)));
                }}
                className="w-full rounded-xl py-4 pl-4 pr-10 text-xl font-black text-center outline-none"
                style={{
                  background: "#1A1A1A", border: "1px solid #2a2a2a", color: "white",
                  WebkitAppearance: "none", MozAppearance: "textfield",
                }}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold"
                style={{ color: "#FF2D78" }}>h</span>
            </div>
          </div>
          <div className="flex-1">
            <label htmlFor={minId} className="block text-xs text-gray-500 mb-1.5 ml-1">분</label>
            <div className="relative">
              <input
                id={minId}
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                placeholder="0"
                value={mins}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  setMins(v === "" ? "" : String(Math.min(59, +v)));
                }}
                className="w-full rounded-xl py-4 pl-4 pr-10 text-xl font-black text-center outline-none"
                style={{
                  background: "#1A1A1A", border: "1px solid #2a2a2a", color: "white",
                  WebkitAppearance: "none", MozAppearance: "textfield",
                }}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold"
                style={{ color: "#FF2D78" }}>m</span>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-gray-600 mb-6 h-4">
          {valid && `→ 하루 총 ${Math.floor(total / 60)}시간 ${total % 60}분 사용`}
        </p>

        <div className="flex flex-col gap-3">
          <button
            disabled={!valid}
            onClick={() => onConfirm(total)}
            className="w-full rounded-2xl py-4 font-black text-base transition-all duration-200"
            style={{
              background: valid ? "linear-gradient(135deg, #FF2D78, #FF6B6B)" : "#1A1A1A",
              color: valid ? "white" : "#444",
              boxShadow: valid ? "0 0 20px #FF2D7855" : "none",
            }}>
            분석 시작하기
          </button>
          <button
            onClick={onRandom}
            className="w-full rounded-2xl py-3 font-bold text-sm"
            style={{ background: "#1A1A1A", color: "#666", border: "1px solid #222" }}>
            모르겠어요 (랜덤으로 해줘) 🎲
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

function MainScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="screen-enter flex flex-col min-h-dvh bg-dark-bg relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full opacity-10"
          style={{ background: "radial-gradient(circle, #FF2D78 0%, transparent 70%)" }} />
        <div className="absolute bottom-1/4 right-1/4 w-60 h-60 rounded-full opacity-8"
          style={{ background: "radial-gradient(circle, #FFE600 0%, transparent 70%)" }} />
      </div>

      <div className="w-full overflow-hidden bg-neon-pink py-2 safe-top">
        <p className="ticker-text text-xs font-bold tracking-widest text-white">
          ⚠️ 경고: 이 테스트는 당신의 뇌 상태를 폭로합니다 &nbsp;&nbsp;&nbsp;
          ⚠️ POPCORN BRAIN DETECTED &nbsp;&nbsp;&nbsp;
          🧠 AI 분석 · 스크린타임 인식 탑재 &nbsp;&nbsp;&nbsp;
        </p>
      </div>

      <div className="flex flex-col flex-1 items-center justify-center px-6 text-center gap-6">
        <div className="relative">
          <div className="animate-bounce-brain text-8xl select-none">🧠</div>
          <div className="absolute -inset-4 rounded-full opacity-20 animate-pulse"
            style={{ background: "radial-gradient(circle, #FF2D78, transparent)" }} />
        </div>

        <div className="space-y-2">
          <p className="text-sm tracking-[0.3em] font-bold uppercase"
            style={{ color: "#FFE600", textShadow: "0 0 10px #FFE600" }}>
            AI 도파민 진단
          </p>
          <h1 className="text-4xl font-black leading-tight"
            style={{ fontFamily: "'Black Han Sans', sans-serif" }}>
            당신의 뇌는<br />
            <span style={{ color: "#FF2D78", textShadow: "0 0 15px #FF2D78" }}>
              튀겨지는 중
            </span>
            인가요?
          </h1>
        </div>

        <p className="text-sm text-gray-400 leading-relaxed max-w-xs">
          스크린타임 스크린샷 하나로<br />
          <span style={{ color: "#FFE600" }}>당신의 팝콘 브레인 지수</span>를 측정합니다
        </p>

        {/* 5단계 미리보기 */}
        <div className="w-full max-w-xs space-y-1.5">
          {(Object.entries(TIERS) as [TierKey, typeof TIERS[TierKey]][]).map(([, t]) => (
            <div key={t.tier} className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{ background: "#0f0f0f", border: "1px solid #1a1a1a" }}>
              <span className="text-base">{t.emoji}</span>
              <span className="text-xs font-bold" style={{ color: t.color }}>{t.tier}</span>
            </div>
          ))}
        </div>

        <button
          onClick={onStart}
          className="btn-neon-pink w-full max-w-xs rounded-2xl py-5 text-lg font-black tracking-wide"
          style={{ boxShadow: "0 0 30px #FF2D7866" }}>
          내 뇌 상태 확인하기 🔥
        </button>

        <p className="text-[11px] text-gray-600">이미지는 기기 내에서만 처리되며 서버로 전송되지 않습니다</p>
      </div>
      <div className="safe-bottom" />
    </div>
  );
}

// ─── Upload Screen ────────────────────────────────────────────────────────────

function UploadScreen({
  onBack,
  onUpload,
}: {
  onBack: () => void;
  onUpload: (file: File) => void;
}) {
  const [device, setDevice] = useState<"iphone" | "android">("iphone");
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
  }, []);

  return (
    <div className="screen-enter flex flex-col min-h-dvh bg-dark-bg">
      <div className="flex items-center gap-4 px-5 safe-top pt-5 pb-4">
        <button onClick={onBack}
          className="w-10 h-10 rounded-full flex items-center justify-center"
          style={{ background: "#1A1A1A", border: "1px solid #2a2a2a" }}>
          <span className="text-lg">←</span>
        </button>
        <h2 className="font-black text-lg">스크린타임 업로드</h2>
      </div>

      <div className="flex-1 flex flex-col px-5 gap-5">
        <div className="flex rounded-xl overflow-hidden"
          style={{ background: "#1A1A1A", border: "1px solid #2a2a2a" }}>
          {(["iphone", "android"] as const).map((d) => (
            <button key={d} onClick={() => setDevice(d)}
              className="flex-1 py-3 font-bold text-sm transition-all duration-200"
              style={{
                background: device === d ? "#FF2D78" : "transparent",
                color: device === d ? "white" : "#666",
              }}>
              {d === "iphone" ? "📱 iPhone" : "🤖 Android"}
            </button>
          ))}
        </div>

        <div className="rounded-xl p-4 text-sm"
          style={{ background: "#111", border: "1px solid #222" }}>
          <p className="font-bold mb-2" style={{ color: "#FFE600" }}>📍 스크린샷 찍는 법</p>
          <p className="text-gray-400 text-xs leading-relaxed">
            {device === "iphone"
              ? "설정 → 스크린 타임 → 전체 활동 보기 화면을 캡쳐해주세요"
              : "설정 → 디지털 웰빙 → 대시보드 화면을 캡쳐해주세요"}
          </p>
        </div>

        <div
          className="relative flex-1 rounded-2xl flex flex-col items-center justify-center gap-4 transition-all duration-200 cursor-pointer"
          style={{
            background: dragging ? "#1a0a10" : "#0f0f0f",
            border: `2px dashed ${dragging || preview ? "#FF2D78" : "#2a2a2a"}`,
            boxShadow: dragging ? "0 0 30px #FF2D7844" : "none",
            minHeight: "240px",
          }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
          onClick={() => inputRef.current?.click()}
        >
          <input ref={inputRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="preview" className="max-h-48 rounded-xl object-contain" />
              <p className="text-xs" style={{ color: "#FF2D78" }}>탭해서 변경하기</p>
            </>
          ) : (
            <>
              <div className="text-5xl animate-float">📸</div>
              <div className="text-center">
                <p className="font-bold text-white">스크린샷을 올려주세요</p>
                <p className="text-xs text-gray-500 mt-1">탭하거나 드래그 &amp; 드롭</p>
              </div>
              <p className="text-[10px] text-gray-600">JPG, PNG, HEIC 지원</p>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="text-xs" style={{ color: "#4ade80" }}>✦</span>
          <p className="text-[11px] text-gray-500">
            AI가 이미지에서 사용 시간과 앱 정보를 자동 인식합니다
          </p>
        </div>

        <button
          onClick={() => selectedFile && onUpload(selectedFile)}
          disabled={!selectedFile}
          className="w-full rounded-2xl py-5 font-black text-lg tracking-wide transition-all duration-200 safe-bottom mb-5"
          style={{
            background: selectedFile ? "linear-gradient(135deg, #FF2D78, #FF6B6B)" : "#1A1A1A",
            color: selectedFile ? "white" : "#444",
            boxShadow: selectedFile ? "0 0 25px #FF2D7855" : "none",
          }}>
          {selectedFile ? "AI 분석 시작 🧠" : "사진을 먼저 올려주세요"}
        </button>
      </div>
    </div>
  );
}

// ─── Loading Screen ───────────────────────────────────────────────────────────

function LoadingScreen({ phase }: { phase: OcrPhase }) {
  const [stageIdx, setStageIdx] = useState(0);

  const scanStages = ["이미지 텍스트 인식 중...", "글자 패턴 분석 중...", "사용 시간 추출 중..."];
  const analyzeStages = [
    "AI가 당신의 도파민 중독 경로를\n추적 중...",
    "뇌 신경망 스캔 중...",
    "숏폼 의존도 계산 중...",
    "팝콘 지수 최종 산출 중...",
  ];
  const stages = phase === "scanning" ? scanStages : analyzeStages;

  useEffect(() => {
    setStageIdx(0);
    const id = setInterval(() => setStageIdx((s) => (s + 1) % stages.length), 900);
    return () => clearInterval(id);
  }, [phase, stages.length]);

  const accent = phase === "scanning" ? "#FFE600" : "#FF2D78";

  return (
    <div className="screen-enter flex flex-col min-h-dvh bg-dark-bg items-center justify-center px-6 gap-8">
      <div className="px-4 py-1.5 rounded-full text-xs font-bold tracking-widest"
        style={{ background: phase === "scanning" ? "#0a1a1a" : "#1a0a10", border: `1px solid ${accent}`, color: accent }}>
        {phase === "scanning" ? "🔍 OCR 스캔 중" : "🧠 AI 분석 중"}
      </div>

      <div className="relative flex items-center justify-center">
        <div className="absolute w-48 h-48 rounded-full opacity-20 animate-spin-slow"
          style={{ border: `2px solid ${accent}`, borderTopColor: "transparent" }} />
        <div className="absolute w-36 h-36 rounded-full opacity-30"
          style={{ border: `2px solid ${accent}`, borderBottomColor: "transparent", animation: "spinReverse 3s linear infinite" }} />
        <div className="text-7xl z-10 animate-bounce-brain">🧠</div>
      </div>

      <div className="text-center min-h-[3.5rem]">
        <p key={`${phase}-${stageIdx}`}
          className="text-xl font-black leading-relaxed screen-enter whitespace-pre-line"
          style={{ fontFamily: "'Black Han Sans', sans-serif", color: accent, textShadow: `0 0 15px ${accent}` }}>
          {stages[stageIdx]}
        </p>
      </div>

      <div className="w-full max-w-xs">
        <div className="progress-bar">
          <div className="progress-fill"
            style={{
              background: phase === "scanning"
                ? "linear-gradient(90deg, #FFE600, #FF2D78)"
                : "linear-gradient(90deg, #FF2D78, #FFE600)",
              animation: "scanProgress 2.7s ease-in-out infinite",
            }} />
        </div>
      </div>

      <div className="w-full max-w-xs rounded-2xl p-4 text-center"
        style={{ background: "#111", border: "1px solid #1f1f1f" }}>
        <p className="text-[11px] text-gray-500 leading-relaxed">
          💡 <span style={{ color: "#FFE600" }}>팝콘 브레인</span>이란?<br />
          짧고 강렬한 자극에 익숙해진 뇌가<br />
          일상적인 자극에 반응하지 못하는 현상
        </p>
      </div>

      <style jsx>{`
        @keyframes scanProgress {
          0%   { width: 0%;  opacity: 1; }
          70%  { width: 95%; opacity: 1; }
          90%  { width: 95%; opacity: 0.5; }
          100% { width: 0%;  opacity: 0; }
        }
        @keyframes spinReverse {
          from { transform: rotate(0deg); }
          to   { transform: rotate(-360deg); }
        }
      `}</style>
    </div>
  );
}

// ─── 공유 카드 (9:16 · 540×960) ──────────────────────────────────────────────

function getScoreColor(score: number): string {
  if (score < 35) return "#4ade80";
  if (score < 55) return "#FFE600";
  if (score < 75) return "#FF8C00";
  if (score < 90) return "#FF6B6B";
  return "#FF2D78";
}

/**
 * html2canvas로 캡처되는 오프스크린 카드.
 * 540×960 고정 크기 (캡처 시 scale:2 → 1080×1920).
 * backdrop-filter 등 html2canvas 미지원 CSS 미사용.
 */
const ShareCard = forwardRef<HTMLDivElement, { result: AnalysisResult }>(
  ({ result }, ref) => {
    const scoreColor = getScoreColor(result.score);
    const circ = 2 * Math.PI * 80;
    const dashOffset = circ - (result.score / 100) * circ;

    const displayTime = result.totalMinutes >= 60
      ? `${Math.floor(result.totalMinutes / 60)}시간 ${result.totalMinutes % 60}분`
      : `${result.totalMinutes}분`;

    const s = {
      // shorthand style object
      wrap: {
        width: 540,
        height: 960,
        background: "#080808",
        display: "flex",
        flexDirection: "column" as const,
        alignItems: "center",
        position: "relative" as const,
        overflow: "hidden",
        fontFamily: "'Noto Sans KR', system-ui, sans-serif",
        padding: "52px 40px 44px",
        boxSizing: "border-box" as const,
      },
    };

    return (
      <div ref={ref} style={s.wrap}>
        {/* 배경 네온 글로우 */}
        <div style={{
          position: "absolute", top: "38%", left: "50%",
          transform: "translate(-50%,-50%)",
          width: 560, height: 560, borderRadius: "50%",
          background: `radial-gradient(circle, ${scoreColor}1a 0%, transparent 68%)`,
          pointerEvents: "none",
        }} />

        {/* ── 상단 브랜딩 ── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "8px 22px",
          border: "1px solid #FF2D78", borderRadius: 100,
          marginBottom: 36,
        }}>
          <span style={{ fontSize: 13, color: "#FF2D78", fontWeight: 900, letterSpacing: "0.18em" }}>
            🧠 POPCORN BRAIN TEST
          </span>
        </div>

        {/* ── 이모지 ── */}
        <div style={{ fontSize: 100, lineHeight: 1, marginBottom: 16 }}>
          {result.emoji}
        </div>

        {/* ── 단계 뱃지 ── */}
        <div style={{
          padding: "6px 20px", borderRadius: 100, marginBottom: 36,
          background: "#111", border: `1px solid ${scoreColor}`,
        }}>
          <span style={{ fontSize: 16, fontWeight: 900, color: scoreColor }}>
            {result.tier}
          </span>
        </div>

        {/* ── 점수 링 ── */}
        <div style={{ position: "relative", width: 200, height: 200, marginBottom: 36 }}>
          <svg width="200" height="200"
            style={{ position: "absolute", top: 0, left: 0, transform: "rotate(-90deg)" }}>
            <circle cx="100" cy="100" r="80" fill="none" stroke="#1A1A1A" strokeWidth="12" />
            <circle cx="100" cy="100" r="80" fill="none"
              stroke={scoreColor} strokeWidth="12" strokeLinecap="round"
              strokeDasharray={circ} strokeDashoffset={dashOffset} />
          </svg>
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
          }}>
            <span style={{ fontSize: 58, fontWeight: 900, color: scoreColor, lineHeight: 1 }}>
              {result.score}
            </span>
            <span style={{ fontSize: 18, color: "#555", marginTop: 2 }}>%</span>
          </div>
        </div>

        {/* ── 사용 시간 ── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          marginBottom: 24,
        }}>
          <span style={{ fontSize: 13, color: "#444" }}>📊</span>
          <span style={{ fontSize: 14, color: "#555" }}>하루 스크린 타임</span>
          <span style={{ fontSize: 14, fontWeight: 900, color: "#FFE600" }}>{displayTime}</span>
        </div>

        {/* ── 한 줄 평 ── */}
        <div style={{
          width: "100%", background: "#0d0d0d",
          border: `1px solid ${scoreColor}44`, borderRadius: 20,
          padding: "22px 24px", textAlign: "center",
          marginBottom: 16, position: "relative",
        }}>
          <div style={{
            position: "absolute", top: 0, left: "15%", right: "15%", height: 1,
            background: `linear-gradient(90deg, transparent, ${scoreColor}, transparent)`,
          }} />
          <div style={{ fontSize: 26, marginBottom: 10 }}>💬</div>
          <p style={{
            fontSize: 17, fontWeight: 900, color: scoreColor,
            lineHeight: 1.6, margin: 0, wordBreak: "keep-all",
          }}>
            "{result.roast}"
          </p>
        </div>

        {/* ── 숏폼 앱 가산점 ── */}
        {result.shortFormApp && (
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "#1a0a10", border: "1px solid #FF2D7866",
            borderRadius: 10, padding: "7px 14px", marginBottom: 16,
          }}>
            <span style={{ fontSize: 12, color: "#888" }}>📱 {result.shortFormApp} 감지</span>
            <span style={{
              background: "#FF2D78", color: "white",
              padding: "2px 8px", borderRadius: 100,
              fontSize: 11, fontWeight: 900,
            }}>+10 가산점</span>
          </div>
        )}

        {/* ── 스페이서 ── */}
        <div style={{ flex: 1 }} />

        {/* ── 하단 구분선 ── */}
        <div style={{
          width: "100%", height: 1, marginBottom: 18,
          background: "linear-gradient(90deg, transparent, #2a2a2a, transparent)",
        }} />

        {/* ── 해시태그 + URL ── */}
        <p style={{ fontSize: 12, color: "#333", margin: "0 0 6px", letterSpacing: "0.05em" }}>
          #팝콘브레인 &nbsp;#뇌테스트 &nbsp;#스크린타임
        </p>
        <p style={{ fontSize: 15, fontWeight: 900, color: "#FF2D78", margin: 0 }}>
          kuchipatchi123.github.io/popcornbrain/
        </p>
      </div>
    );
  }
);
ShareCard.displayName = "ShareCard";

// ─── Result Screen ────────────────────────────────────────────────────────────

function ResultScreen({
  result,
  onRetry,
}: {
  result: AnalysisResult;
  onRetry: () => void;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [animScore, setAnimScore] = useState(0);
  const [saving, setSaving] = useState(false);
  const shareCardRef = useRef<HTMLDivElement>(null);

  const scoreColor = getScoreColor(result.score);

  // 이미지 저장: html2canvas → Web Share API(iOS) or download(데스크톱)
  const handleSave = useCallback(async () => {
    if (!shareCardRef.current || saving) return;
    setSaving(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(shareCardRef.current, {
        scale: 2,           // 540×960 → 1080×1920
        useCORS: true,
        backgroundColor: "#080808",
        logging: false,
        imageTimeout: 0,
      });

      await new Promise<void>((resolve, reject) => {
        canvas.toBlob(async (blob) => {
          if (!blob) { reject(new Error("blob 생성 실패")); return; }
          const file = new File([blob], "popcorn-brain.png", { type: "image/png" });

          // iOS / Android: 파일 공유 API
          if (navigator.share && navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], title: "팝콘 브레인 테스트 결과" });
          } else {
            // 데스크톱: 직접 다운로드
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "popcorn-brain.png";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
          resolve();
        }, "image/png");
      });
    } catch (e) {
      // 사용자가 공유를 취소한 경우 포함 — 조용히 무시
      console.warn("저장 취소 또는 실패:", e);
    } finally {
      setSaving(false);
    }
  }, [saving]);

  useEffect(() => {
    setTimeout(() => setShowBreakdown(true), 500);
    const start = Date.now();
    const tick = () => {
      const progress = Math.min((Date.now() - start) / 1500, 1);
      setAnimScore(Math.round((1 - Math.pow(1 - progress, 3)) * result.score));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [result.score]);

  const circumference = 2 * Math.PI * 54;
  const dashOffset = circumference - (animScore / 100) * circumference;
  const hasBonus = result.shortFormApp !== null;

  const displayTime = result.totalMinutes >= 60
    ? `${Math.floor(result.totalMinutes / 60)}시간 ${result.totalMinutes % 60}분`
    : `${result.totalMinutes}분`;

  return (
    <div className="screen-enter flex flex-col min-h-dvh bg-dark-bg overflow-y-auto">
      {/* 오프스크린 캡처 카드 — 레이아웃에 영향 없음 */}
      <div aria-hidden style={{ position: "fixed", left: "-9999px", top: 0, zIndex: -1 }}>
        <ShareCard ref={shareCardRef} result={result} />
      </div>

      <div className="w-full py-3 text-center safe-top"
        style={{ background: "linear-gradient(90deg, #FF2D78, #FF6B6B)" }}>
        <p className="text-xs font-black tracking-widest">⚡ 팝콘 브레인 진단 완료 ⚡</p>
      </div>

      <div className="flex flex-col items-center px-5 pt-8 pb-6 gap-6">
        {/* 이모지 + 등급 */}
        <div className="text-center space-y-2">
          <div className="text-8xl animate-float">{result.emoji}</div>
          <div className="inline-block px-4 py-1 rounded-full text-xs font-black"
            style={{ background: "#1A1A1A", color: scoreColor, border: `1px solid ${scoreColor}` }}>
            {result.tier}
          </div>
        </div>

        {/* 인식된 시간 */}
        <div className="w-full rounded-xl px-4 py-3 flex items-center gap-3"
          style={{ background: "#111", border: "1px solid #1f1f1f" }}>
          <span className="text-xl">📊</span>
          <div>
            <p className="text-xs text-gray-500">인식된 하루 스크린 타임</p>
            <p className="font-black text-base" style={{ color: "#FFE600" }}>{displayTime}</p>
          </div>
        </div>

        {/* 점수 링 */}
        <div className="relative w-36 h-36">
          <svg width="144" height="144" className="absolute inset-0">
            <circle cx="72" cy="72" r="54" fill="none" stroke="#1A1A1A" strokeWidth="10" />
            <circle cx="72" cy="72" r="54" fill="none"
              stroke={scoreColor} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={circumference} strokeDashoffset={dashOffset}
              style={{ filter: `drop-shadow(0 0 8px ${scoreColor})`, transition: "stroke-dashoffset 0.1s" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-black" style={{ color: scoreColor }}>{animScore}</span>
            <span className="text-sm text-gray-400">%</span>
          </div>
        </div>

        {/* 숏폼 앱 가산점 뱃지 */}
        {hasBonus && (
          <div className="w-full screen-enter">
            <div className="w-full rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              style={{ background: "#1a0a10", border: "1px solid #FF2D78" }}>
              <div className="flex items-center gap-2">
                <span className="text-lg">📱</span>
                <div>
                  <p className="text-xs text-gray-400">{result.shortFormApp} 감지됨</p>
                  <p className="text-[11px]" style={{ color: "#FF2D78" }}>
                    기본 {result.baseScore}% + 10 = {result.score}%
                  </p>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-full font-black text-xs"
                style={{ background: "#FF2D78", color: "white" }}>
                +10 가산점
              </div>
            </div>
          </div>
        )}

        {/* 뼈 때리는 한 줄 평 */}
        <div className="w-full rounded-2xl p-5 text-center relative overflow-hidden"
          style={{ background: "#0f0f0f", border: `1px solid ${scoreColor}33` }}>
          <div className="absolute top-0 left-0 right-0 h-0.5"
            style={{ background: `linear-gradient(90deg, transparent, ${scoreColor}, transparent)` }} />
          <p className="text-2xl mb-3">💬</p>
          <p className="font-black text-lg leading-snug" style={{ color: scoreColor }}>
            "{result.roast}"
          </p>
        </div>

        {/* 상세 분석 */}
        {showBreakdown && (
          <div className="w-full space-y-3 screen-enter">
            <p className="text-xs font-bold text-gray-500 tracking-widest uppercase">상세 분석</p>
            {result.breakdown.map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-gray-300">{item.label}</span>
                  <span className="font-bold" style={{ color: item.color }}>{item.value}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill"
                    style={{
                      background: `linear-gradient(90deg, ${item.color}88, ${item.color})`,
                      width: `${item.value}%`,
                    }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 법적 고지 */}
        <div className="w-full rounded-xl p-3 text-center"
          style={{ background: "#111", border: "1px solid #1f1f1f" }}>
          <p className="text-[10px] text-gray-600 leading-relaxed">
            본 테스트는 재미를 위한 것으로 의학적 진단이 아닙니다.<br />
            실제 스마트폰 과의존이 우려되신다면 전문가 상담을 받으세요.
          </p>
        </div>

        {/* 버튼 */}
        <div className="w-full flex flex-col gap-3 safe-bottom pb-5">
          {/* 이미지 저장 — 메인 CTA */}
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full rounded-2xl py-4 font-black text-base tracking-wide transition-all duration-200 relative overflow-hidden"
            style={{
              background: saving
                ? "#1A1A1A"
                : "linear-gradient(135deg, #FF2D78, #FF6B6B)",
              color: saving ? "#555" : "white",
              boxShadow: saving ? "none" : "0 0 25px #FF2D7855",
            }}>
            {saving ? (
              <span className="flex items-center justify-center gap-2">
                <span className="inline-block w-4 h-4 rounded-full border-2 border-t-transparent border-gray-500 animate-spin" />
                이미지 생성 중...
              </span>
            ) : (
              "결과 저장하기 📸"
            )}
          </button>

          {/* 텍스트 공유 */}
          <button
            className="w-full rounded-2xl py-4 font-bold text-sm"
            style={{ background: "#1A1A1A", color: "#aaa", border: "1px solid #2a2a2a" }}
            onClick={() => {
              if (navigator.share) {
                navigator.share({
                  title: "팝콘 브레인 지수 테스트",
                  text: `나의 팝콘 브레인 지수는 ${result.score}%!\n${result.tier}\n"${result.roast}"`,
                  url: window.location.href,
                });
              }
            }}>
            텍스트로 공유하기 📤
          </button>

          <button onClick={onRetry}
            className="w-full rounded-2xl py-3 font-bold text-sm"
            style={{ background: "transparent", color: "#555", border: "1px solid #1f1f1f" }}>
            다시 테스트하기
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const [screen, setScreen] = useState<Screen>("main");
  const [ocrPhase, setOcrPhase] = useState<OcrPhase>("scanning");
  const [showManualInput, setShowManualInput] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleUpload = useCallback(async (file: File) => {
    setScreen("loading");
    setOcrPhase("scanning");
    setShowManualInput(false);

    const MIN_DISPLAY_MS = 3000;
    const startTime = Date.now();

    let ocrData: ScreenTimeData | null = null;
    try {
      ocrData = await runOCR(file);
    } catch {
      ocrData = null;
    }

    const elapsed = Date.now() - startTime;
    if (elapsed < MIN_DISPLAY_MS) {
      await new Promise((r) => setTimeout(r, MIN_DISPLAY_MS - elapsed));
    }

    if (ocrData) {
      setOcrPhase("analyzing");
      await new Promise((r) => setTimeout(r, 1800));
      setResult(buildResult(ocrData.totalMinutes, ocrData.shortFormApp));
      setScreen("result");
    } else {
      setShowManualInput(true);
    }
  }, []);

  const handleManualConfirm = useCallback((totalMinutes: number) => {
    setShowManualInput(false);
    setOcrPhase("analyzing");
    setTimeout(() => {
      setResult(buildResult(totalMinutes, null));
      setScreen("result");
    }, 1800);
  }, []);

  const handleRandom = useCallback(() => {
    const randomMinutes = Math.floor(Math.random() * (660 - 20) + 20);
    handleManualConfirm(randomMinutes);
  }, [handleManualConfirm]);

  const handleRetry = useCallback(() => {
    setResult(null);
    setScreen("main");
    setOcrPhase("scanning");
    setShowManualInput(false);
  }, []);

  return (
    <main className="relative max-w-md mx-auto min-h-dvh" style={{ background: "#080808" }}>
      {screen === "main" && <MainScreen onStart={() => setScreen("upload")} />}
      {screen === "upload" && (
        <UploadScreen onBack={() => setScreen("main")} onUpload={handleUpload} />
      )}
      {screen === "loading" && (
        <>
          <LoadingScreen phase={ocrPhase} />
          {showManualInput && (
            <ManualInputModal onConfirm={handleManualConfirm} onRandom={handleRandom} />
          )}
        </>
      )}
      {screen === "result" && result && (
        <ResultScreen result={result} onRetry={handleRetry} />
      )}
    </main>
  );
}
