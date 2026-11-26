// The archipelago: where the islands sit, how high the ground is under any point,
// and the one projection every drawing goes through. One job, no game rules here.
import { FIELD } from './config.js';

/**
 * Islands are smooth bumps: height falls to the sea with a squared falloff, so the
 * shoreline is a beach ring and the middle is flat enough for a runway. The home
 * island and the two hop islands carry a runway each; Pulau Api carries the volcano.
 */
export const ISLANDS = [
  { id: 'home', name: 'Pulau Arunika', x: 0, z: 0, radius: 6200, height: 130, runway: true },
  { id: 'kencana', name: 'Pulau Kencana', x: -9800, z: 19500, radius: 4600, height: 260, runway: true },
  { id: 'api', name: 'Pulau Api', x: 8800, z: 33500, radius: 5200, height: 640, runway: true, volcano: true },
  { id: 'islet-west', name: 'Batu Barat', x: -7200, z: 9000, radius: 1500, height: 90, runway: false },
  { id: 'islet-east', name: 'Batu Timur', x: 6400, z: 14500, radius: 1200, height: 70, runway: false },
  { id: 'islet-far', name: 'Batu Jauh', x: -3500, z: 29000, radius: 1700, height: 110, runway: false },
  { id: 'islet-south', name: 'Karang Selatan', x: 4200, z: -6500, radius: 1400, height: 60, runway: false },
];

/**
 * Runways are flat strips on their island, 2600 ft long and 260 ft wide, pointing
 * north (heading 0) so every approach reads the same. `z0` is the threshold end.
 */
export const RUNWAYS = [
  { island: 'home', x: 0, z0: -600, z1: 2000, height: 26 },
  { island: 'kencana', x: -9800, z0: 18200, z1: 20800, height: 34 },
  { island: 'api', x: 8800, z0: 32200, z1: 34800, height: 44 },
];

/** Ground height in feet at a world point: island bumps, flattened over runways. */
export function heightAt(x, z) {
  let height = 0;
  for (const island of ISLANDS) {
    const dx = (x - island.x) / island.radius;
    const dz = (z - island.z) / island.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= 1) continue;
    const bump = island.height * (1 - d2) * (1 - d2);
    if (bump > height) height = bump;
  }
  for (const runway of RUNWAYS) {
    // The strip itself is flat, and so is a wide corridor past its far end and
    // along its approach: a plane lifting off must not meet a rising hill the
    // moment it leaves the numbers, and an approach must not either. The flat
    // ground fades back into the island over about 2200 ft before the numbers.
    const dx = Math.abs(x - runway.x);
    if (dx < 1000 && z >= runway.z0 - 2500 && z <= runway.z1 + 5000) {
      const lateral = dx < 260 ? 1 : Math.max(0, (1000 - dx) / 740);
      let along = 1;
      if (z < runway.z0 - 300) along = Math.max(0, (z - (runway.z0 - 2500)) / 2200);
      else if (z > runway.z1 + 300) along = Math.max(0, (runway.z1 + 5000 - z) / 4700);
      const edge = lateral * along;
      height = height * (1 - edge) + runway.height * edge;
    }
  }
  return height;
}

/** The runway a point is over, or null when the point is not on one. */
export function runwayAt(x, z) {
  for (const runway of RUNWAYS) {
    if (Math.abs(x - runway.x) < 130 && z >= runway.z0 && z <= runway.z1) return runway;
  }
  return null;
}

/**
 * The camera: a point behind and above the plane, looking along its heading.
 * `pitch` is the camera's own downward tilt in radians (positive looks down).
 */
export function makeCamera(plane) {
  const back = 34;
  const sin = Math.sin(plane.heading);
  const cos = Math.cos(plane.heading);
  return {
    x: plane.x - sin * back,
    y: plane.y + 16,
    z: plane.z - cos * back,
    sin,
    cos,
    pitch: 0.045 + plane.pitch * 0.55,
  };
}

/**
 * Project a world point to screen space. Returns null when the point is behind
 * the camera or too close to draw. `focal` is the projection scale in pixels.
 */
export function project(camera, wx, wy, wz, focal, horizonY) {
  const dx = wx - camera.x;
  const dy = wy - camera.y;
  const dz = wz - camera.z;
  const forward = dx * camera.sin + dz * camera.cos;
  if (forward < 8) return null;
  const right = dx * camera.cos - dz * camera.sin;
  const up = dy + forward * camera.pitch;
  const scale = focal / forward;
  return {
    x: FIELD.width / 2 + right * scale,
    y: horizonY - up * scale,
    scale,
    forward,
  };
}

/** Focal length for the 1280-wide frame: a comfortable 55-degree field of view. */
export function focalLength() {
  return FIELD.width * 0.92;
}
