/**
 * Camera rooms (V04 hook): when the player stands inside a walk-in venue, the follow camera stays inside that room,
 * under its ceiling. Empty in the original town (the camera behaves exactly as before); ?town=new fills it from the
 * venues' room data (src/world/town/colliders.ts).
 */
export interface CameraRoom { box: { x: number; z: number; hw: number; hd: number; rot: number }; ceiling: number }

export const cameraRooms: { at: ((x: number, z: number) => CameraRoom | null) | null } = { at: null };

/** Clamps (x, z) into the room, `inset` metres inside its walls (pure; returns a new point). */
export function clampIntoRoom(room: CameraRoom, x: number, z: number, inset = 0.3): { x: number; z: number } {
  const { box } = room;
  const c = Math.cos(box.rot), s = Math.sin(box.rot);
  const dx = x - box.x, dz = z - box.z;
  const lx = Math.max(-box.hw + inset, Math.min(box.hw - inset, dx * c - dz * s));
  const lz = Math.max(-box.hd + inset, Math.min(box.hd - inset, dx * s + dz * c));
  return { x: box.x + lx * c + lz * s, z: box.z - lx * s + lz * c };
}
