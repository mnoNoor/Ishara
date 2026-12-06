export interface SingleHoldTemplate {
  variantId: number;
  word: string;
  arabicText: string;
  vector: number[];
}

export interface SingleHoldMatchResult {
  word: string;
  arabicText: string;
  confidence: number;
}

export interface SingleHoldMatcherOptions {
  maxDistance?: number;
  minMargin?: number;
}

const DEFAULT_OPTIONS: Required<SingleHoldMatcherOptions> = {
  maxDistance: 1.0,
  minMargin: 0.12,
};

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function classifySingleHold(
  vector: number[],
  templates: SingleHoldTemplate[],
  options: SingleHoldMatcherOptions = {},
): SingleHoldMatchResult | null {
  if (templates.length === 0) return null;

  const opts = { ...DEFAULT_OPTIONS, ...options };

  const bestByWord = new Map<
    string,
    { template: SingleHoldTemplate; distance: number }
  >();
  for (const template of templates) {
    const distance = euclideanDistance(vector, template.vector);
    const current = bestByWord.get(template.arabicText);
    if (!current || distance < current.distance) {
      bestByWord.set(template.arabicText, { template, distance });
    }
  }

  const scored = [...bestByWord.values()].sort(
    (a, b) => a.distance - b.distance,
  );

  const best = scored[0];
  if (best.distance > opts.maxDistance) return null;

  const second = scored[1];
  if (second && second.distance - best.distance < opts.minMargin) {
    return null;
  }

  return {
    word: best.template.word,
    arabicText: best.template.arabicText,
    confidence: Math.max(0, 1 - best.distance / opts.maxDistance),
  };
}
