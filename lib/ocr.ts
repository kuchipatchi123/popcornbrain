import { createWorker } from "tesseract.js";

// ─── 인터페이스 ────────────────────────────────────────────────────────────

export interface ScreenTimeData {
  totalMinutes: number;
  hours: number;
  minutes: number;
  rawText: string;
  confidence: number;
  shortFormApp: string | null; // 감지된 숏폼 앱 이름 (없으면 null)
}

// ─── 숏폼 앱 감지 ─────────────────────────────────────────────────────────

/**
 * 앱 이름 → OCR 텍스트에서 매칭할 정규식 목록.
 * 한/영 표기 + 오탈자 허용 패턴 포함.
 */
const SHORT_FORM_APPS: { name: string; patterns: RegExp[] }[] = [
  {
    name: "YouTube",
    patterns: [/you\s*tube/i, /유튜브/, /유 ?튜 ?브/],
  },
  {
    name: "YouTube Shorts",
    patterns: [/shorts/i, /쇼츠/, /ショーツ/],
  },
  {
    name: "Instagram",
    patterns: [/instagram/i, /인스타그램/, /인스타(?!그램)/, /insta(?:gram)?/i],
  },
  {
    name: "Instagram Reels",
    patterns: [/reels?/i, /릴스/],
  },
  {
    name: "TikTok",
    patterns: [/tik\s*tok/i, /틱톡/, /tic\s*toc/i],
  },
  {
    name: "Facebook",
    patterns: [/facebook/i, /페이스북/],
  },
  {
    name: "Twitter / X",
    patterns: [/\btwitter\b/i, /\b(?:x\.com|트위터)\b/],
  },
];

/**
 * OCR 텍스트에서 숏폼 앱 이름을 반환. 없으면 null.
 * 우선순위: 목록 순서 (TikTok·Shorts 등이 뒤에 있어도 먼저 감지된 순서로 반환).
 */
export function detectShortFormApp(text: string): string | null {
  for (const app of SHORT_FORM_APPS) {
    if (app.patterns.some((p) => p.test(text))) return app.name;
  }
  return null;
}

// ─── 시간 파싱 ─────────────────────────────────────────────────────────────

/**
 * 인식된 텍스트에서 시간/분 패턴 추출.
 * 한국어(시간·분)와 영어(h·m), iOS 콜론 포맷을 모두 지원.
 */
export function parseTimeFromText(text: string): { hours: number; minutes: number } | null {
  const t = text.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ");

  // 한국어: "5시간 30분"
  const korFull = /(\d+)\s*시간\s*(\d+)\s*분/.exec(t);
  if (korFull) return { hours: +korFull[1], minutes: +korFull[2] };

  // 한국어: "5시간" (분은 선택)
  const korHour = /(\d+)\s*시간/.exec(t);
  if (korHour) {
    const m = /(\d+)\s*분/.exec(t);
    return { hours: +korHour[1], minutes: m ? +m[1] : 0 };
  }

  // 한국어: "30분" 단독
  const korMin = /(\d+)\s*분/.exec(t);
  if (korMin) return { hours: 0, minutes: +korMin[1] };

  // 영어: "5h 30m" / "5hr 30min"
  const engFull =
    /(\d+)\s*h(?:r|rs|our|ours)?\s*(\d+)\s*m(?:in|ins|inutes?)?(?!\w)/i.exec(t);
  if (engFull) return { hours: +engFull[1], minutes: +engFull[2] };

  // 영어: "5h" 단독
  const engHour = /(\d+)\s*h(?:r|rs|our|ours)?(?!\w)/i.exec(t);
  if (engHour) {
    const m = /(\d+)\s*m(?:in|ins|inutes?)?(?!\w)/i.exec(t);
    return { hours: +engHour[1], minutes: m ? +m[1] : 0 };
  }

  // 영어: "30m" 단독
  const engMin = /(\d+)\s*m(?:in|ins|inutes?)?(?!\w)/i.exec(t);
  if (engMin) return { hours: 0, minutes: +engMin[1] };

  // iOS 콜론 포맷: "5:30"
  const colon = /\b([0-2]?\d):([0-5]\d)\b/.exec(t);
  if (colon) return { hours: +colon[1], minutes: +colon[2] };

  return null;
}

// ─── 점수 계산 ─────────────────────────────────────────────────────────────

/**
 * 5단계 팝콘 브레인 지수 (0–99).
 *
 * 단계 기준 (분):
 *   T1  < 180   →  5–34   갓생러인 척하는 선비 뇌
 *   T2  180–299 → 35–54   살짝 노릇해진 뇌
 *   T3  300–419 → 55–74   본격적으로 튀겨지는 중
 *   T4  420–599 → 75–89   카라멜 팝콘 그 자체
 *   T5  ≥ 600  → 90–99   형체도 없이 타버린 팝콘
 *
 * 숏폼 앱 감지 시 +10 가산 (max 99).
 */
export function minutesToScore(totalMinutes: number, hasShortFormBonus: boolean): number {
  let base: number;

  if (totalMinutes < 180)        // T1: 3시간 미만
    base = Math.round(5 + (totalMinutes / 179) * 29);           // 5 → 34
  else if (totalMinutes < 300)   // T2: 3~5시간
    base = Math.round(35 + ((totalMinutes - 180) / 119) * 19);  // 35 → 54
  else if (totalMinutes < 480)   // T3: 5~8시간
    base = Math.round(55 + ((totalMinutes - 300) / 179) * 19);  // 55 → 74
  else if (totalMinutes < 660)   // T4: 8~11시간
    base = Math.round(75 + ((totalMinutes - 480) / 179) * 14);  // 75 → 89
  else                           // T5: 11시간+
    base = Math.min(99, Math.round(90 + ((totalMinutes - 660) / 300) * 9)); // 90 → 99

  return Math.min(99, base + (hasShortFormBonus ? 10 : 0));
}

// ─── OCR 실행 ──────────────────────────────────────────────────────────────

/**
 * 이미지 파일을 Tesseract.js로 인식해 스크린타임 + 앱 감지 결과 반환.
 * timeoutMs 초과 시 null.
 */
export async function runOCR(
  imageFile: File,
  timeoutMs = 10_000
): Promise<ScreenTimeData | null> {
  const worker = await createWorker(["kor", "eng"], 1, {
    logger: () => {},
  });

  const imageUrl = URL.createObjectURL(imageFile);

  const ocrJob = (async () => {
    try {
      const { data } = await worker.recognize(imageUrl);
      URL.revokeObjectURL(imageUrl);

      const parsed = parseTimeFromText(data.text);
      if (!parsed) return null;

      const totalMinutes = parsed.hours * 60 + parsed.minutes;
      if (totalMinutes === 0) return null;

      return {
        totalMinutes,
        hours: parsed.hours,
        minutes: parsed.minutes,
        rawText: data.text,
        confidence: data.confidence,
        shortFormApp: detectShortFormApp(data.text),
      } satisfies ScreenTimeData;
    } finally {
      await worker.terminate();
    }
  })();

  const timeoutJob = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));

  return Promise.race([ocrJob, timeoutJob]);
}
