import type { Frame, Landmark } from "../../db/db.types.js";

const HAND_WEIGHT = 0.65;
const POSE_WEIGHT = 0.15;
const FACE_WEIGHT = 0.2;

type LandmarkSet = Landmark[];

function landmarkDistance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function averageLandmarkDistance(
  current: LandmarkSet,
  previous: LandmarkSet,
): number | null {
  if (current.length === 0 || previous.length === 0) return null;
  if (current.length !== previous.length) return Infinity;

  let total = 0;
  for (let i = 0; i < current.length; i++) {
    total += landmarkDistance(current[i], previous[i]);
  }
  return total / current.length;
}

function handsOf(frame: Frame): LandmarkSet[] {
  const hands: LandmarkSet[] = [];
  if (frame.hands.left) hands.push(frame.hands.left.landmarks);
  if (frame.hands.right) hands.push(frame.hands.right.landmarks);
  return hands.sort((a, b) => (a[0]?.x ?? 0) - (b[0]?.x ?? 0));
}

function modalChange(
  current: LandmarkSet | null,
  previous: LandmarkSet | null,
): number | null {
  if (!current || !previous) return null;
  return averageLandmarkDistance(current, previous);
}

export function frameDistance(current: Frame, previous: Frame): number {
  const currentHands = handsOf(current);
  const previousHands = handsOf(previous);
  if (currentHands.length !== previousHands.length) return Infinity;

  let weightedDistance = 0;
  let totalWeight = 0;

  for (let i = 0; i < currentHands.length; i++) {
    const distance = averageLandmarkDistance(currentHands[i], previousHands[i]);
    if (distance === null) continue;
    weightedDistance += distance * (HAND_WEIGHT / 2);
    totalWeight += HAND_WEIGHT / 2;
  }

  const pose = modalChange(
    current.pose?.landmarks ?? null,
    previous.pose?.landmarks ?? null,
  );
  if (pose !== null) {
    weightedDistance += pose * POSE_WEIGHT;
    totalWeight += POSE_WEIGHT;
  }

  const face = modalChange(
    current.face?.landmarks ?? null,
    previous.face?.landmarks ?? null,
  );
  if (face !== null) {
    weightedDistance += face * FACE_WEIGHT;
    totalWeight += FACE_WEIGHT;
  }

  if (totalWeight === 0) return Infinity;
  return weightedDistance / totalWeight;
}
