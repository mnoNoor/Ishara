import type { Landmark, VisionFrame } from "./types";

type RawPoint = Landmark & { visibility?: number };

export interface PayloadPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PayloadLandmarks {
  landmarks: PayloadPoint[];
}

export interface PayloadFrame {
  timestamp: number;
  hands: {
    left: PayloadLandmarks | null;
    right: PayloadLandmarks | null;
  };
  pose: PayloadLandmarks | null;
  face: PayloadLandmarks | null;
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function point(source: RawPoint, keepVisibility = false): PayloadPoint {
  const result: PayloadPoint = {
    x: round(source.x),
    y: round(source.y),
    z: round(source.z),
  };
  if (keepVisibility && typeof source.visibility === "number") {
    result.visibility = round(source.visibility, 2);
  }
  return result;
}

export function hasHand(frame: VisionFrame): boolean {
  return frame.hands.left !== null || frame.hands.right !== null;
}

export function trimToHands(frames: VisionFrame[]): VisionFrame[] {
  let first = -1;
  let last = -1;
  for (let i = 0; i < frames.length; i++) {
    if (hasHand(frames[i])) {
      if (first === -1) first = i;
      last = i;
    }
  }
  return first === -1 ? [] : frames.slice(first, last + 1);
}

export function toPayloadFrame(frame: VisionFrame): PayloadFrame {
  return {
    timestamp: round(frame.timestamp, 3),
    hands: {
      left: frame.hands.left
        ? { landmarks: frame.hands.left.landmarks.map((p) => point(p)) }
        : null,
      right: frame.hands.right
        ? { landmarks: frame.hands.right.landmarks.map((p) => point(p)) }
        : null,
    },
    pose: frame.pose
      ? { landmarks: frame.pose.landmarks.map((p) => point(p, true)) }
      : null,
    face: frame.face
      ? { landmarks: frame.face.landmarks.map((p) => point(p)) }
      : null,
  };
}

export function emptyPayloadFrame(timestamp: number): PayloadFrame {
  return {
    timestamp: round(timestamp, 3),
    hands: { left: null, right: null },
    pose: null,
    face: null,
  };
}
