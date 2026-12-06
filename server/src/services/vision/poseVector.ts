import type { Frame, Landmark } from "../../db/db.types.js";

const LANDMARK_COUNT = 21;
const COORDS_PER_POINT = 3;
const HAND_SHAPE_SIZE = LANDMARK_COUNT * COORDS_PER_POINT;
const MAX_HANDS = 2;

const POSE_LEFT_SHOULDER = 1;
const POSE_RIGHT_SHOULDER = 2;

const FACE_MOUTH_INDEX = 0;
const FACE_NOSE_INDEX = 1;

function zero2(): number[] {
  return [0, 0];
}

function midpoint(a: Landmark, b: Landmark): Landmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
  };
}

function distance3(a: Landmark, b: Landmark): number {
  return Math.sqrt(
    (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + ((a.z ?? 0) - (b.z ?? 0)) ** 2,
  );
}

interface BodyFrame {
  origin: Landmark;
  scale: number;
}

function buildBodyFrame(
  poseLandmarks: Landmark[] | undefined,
): BodyFrame | null {
  const left = poseLandmarks?.[POSE_LEFT_SHOULDER];
  const right = poseLandmarks?.[POSE_RIGHT_SHOULDER];
  if (!left || !right) return null;

  return {
    origin: midpoint(left, right),
    scale: Math.max(distance3(left, right), 1e-6),
  };
}

function toBodyRelative(
  point: Landmark | undefined,
  frame: BodyFrame | null,
): number[] {
  if (!point || !frame) return zero2();
  return [
    (point.x - frame.origin.x) / frame.scale,
    (point.y - frame.origin.y) / frame.scale,
  ];
}

function handShapeVector(landmarks: Landmark[] | undefined): number[] {
  if (!landmarks || landmarks.length !== LANDMARK_COUNT) {
    return new Array(HAND_SHAPE_SIZE).fill(0);
  }
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const scale = Math.max(distance3(middleMcp, wrist), 1e-6);

  const vector: number[] = [];
  for (const point of landmarks) {
    vector.push(
      (point.x - wrist.x) / scale,
      (point.y - wrist.y) / scale,
      ((point.z ?? 0) - (wrist.z ?? 0)) / scale,
    );
  }
  return vector;
}

function handsBySlot(frame: Frame): Landmark[][] {
  const hands: Landmark[][] = [];
  if (frame.hands.left?.landmarks?.length)
    hands.push(frame.hands.left.landmarks);
  if (frame.hands.right?.landmarks?.length)
    hands.push(frame.hands.right.landmarks);
  return hands.sort((a, b) => a[0].x - b[0].x);
}

export function frameToPoseVector(frame: Frame): number[] {
  const bodyFrame = buildBodyFrame(frame.pose?.landmarks);
  const hands = handsBySlot(frame);
  const vector: number[] = [];

  for (let slot = 0; slot < MAX_HANDS; slot++) {
    const landmarks: Landmark[] | undefined = hands[slot];
    vector.push(...handShapeVector(landmarks));
    vector.push(...toBodyRelative(landmarks?.[0], bodyFrame));
  }

  const mouth = frame.face?.landmarks?.[FACE_MOUTH_INDEX];
  const nose = frame.face?.landmarks?.[FACE_NOSE_INDEX];
  vector.push(...toBodyRelative(mouth, bodyFrame));
  vector.push(...toBodyRelative(nose, bodyFrame));

  return vector;
}

export const POSE_VECTOR_SIZE = (HAND_SHAPE_SIZE + 2) * MAX_HANDS + 2 + 2;
