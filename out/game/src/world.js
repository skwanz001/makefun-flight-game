// The game itself: missions, rings, landings, crashes and the score. The renderer
// paints this state; the physics of flying lives in aircraft.js.
import { LANDING, LIVES, MISSIONS, PLANE, RING, STEP } from './config.js';
import { createPlane, stepPlane } from './aircraft.js';
import { heightAt, RUNWAYS, runwayAt } from './terrain.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_FUEL = 2;
export const EVENT_LANDED = 4;
export const EVENT_CRASH = 8;
export const EVENT_MISSION = 16;
export const EVENT_OVER = 32;
export const EVENT_TOUCHDOWN = 64;

const COURSE = {
  'ring-run': [
    { x: 1200, y: 520, z: 5200 },
    { x: -1800, y: 760, z: 8600 },
    { x: 2400, y: 480, z: 12000 },
    { x: -600, y: 900, z: 15400, fuel: true },
    { x: -3200, y: 640, z: 19000 },
    { x: 800, y: 1050, z: 22400 },
    { x: 3400, y: 580, z: 25800 },
    { x: -1400, y: 820, z: 29200 },
  ],
  'storm-courier': [
    { x: -2600, y: 700, z: 6500 },
    { x: 2200, y: 420, z: 11500 },
    { x: -3800, y: 980, z: 16800, fuel: true },
    { x: 1400, y: 560, z: 22400 },
    { x: 4200, y: 1100, z: 28200, fuel: true },
    { x: -800, y: 640, z: 34200 },
  ],
};

/** The runway a mission leg asks the pilot to land on. */
export function legRunway(mission, leg) {
  if (mission.id !== 'island-hop') return RUNWAYS[0];
  const order = ['kencana', 'api', 'home'];
  const island = order[Math.min(leg, order.length - 1)];
  return RUNWAYS.find((runway) => runway.island === island);
}

export function createWorld(random) {
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: random.range(-22000, 22000),
      y: random.range(1500, 2600),
      z: random.range(-6000, 46000),
      size: random.range(500, 1500),
      drift: random.range(4, 12),
    });
  }

  const world = {
    random,
    clouds,
    state: null,
  };

  function buildMission(index) {
    const mission = MISSIONS[index];
    const rings = (COURSE[mission.id] ?? []).map((spot) => ({
      x: spot.x,
      y: spot.y,
      z: spot.z,
      radius: RING.radius,
      fuel: Boolean(spot.fuel),
      passed: false,
      missed: false,
      flash: 0,
    }));
    return {
      index,
      mission,
      rings,
      leg: 0,
      ringsPassed: 0,
      landingsDone: 0,
      missionTime: 0,
      timeBonus: 0,
      // Which end of the target runway the approach comes from: locked when
      // the leg starts, so crossing the runway's midpoint on final cannot flip
      // the approach around behind the aeroplane.
      approachSide: 'south',
    };
  }

  /** Lock the approach side for the current leg from where the plane is now. */
  function setApproachSide(state) {
    const runway = legRunway(state.mission.mission, state.mission.leg);
    const midZ = (runway.z0 + runway.z1) / 2;
    state.mission.approachSide = state.plane.z <= midZ ? 'south' : 'north';
  }

  function reset() {
    world.state = {
      plane: createPlane(),
      clouds,
      mission: buildMission(0),
      score: 0,
      lives: LIVES,
      status: 'flying',
      message: '',
      messageTimer: 0,
      banner: '',
      bannerTimer: 0,
      groundStop: 0,
      crashTimer: 0,
      attractTime: 0,
      totalTime: 0,
      campaignDone: false,
      best: 0,
    };
    world.state.plane.fuel = MISSIONS[0].fuelStart;
    setApproachSide(world.state);
    return world.state;
  }

  function respawn(state) {
    const plane = state.plane;
    const mission = state.mission;
    plane.x = 0;
    plane.y = 600;
    plane.z = -200;
    plane.heading = 0;
    plane.pitch = 0;
    plane.bank = 0;
    plane.speedKts = 125;
    plane.throttle = 0.7;
    plane.onGround = false;
    plane.fuel = Math.max(plane.fuel, 60);
    plane.stalled = false;
    if (mission.mission.id === 'island-hop' && mission.leg > 0) {
      const runway = legRunway(mission.mission, mission.leg - 1);
      plane.x = runway.x;
      plane.z = runway.z0 - 2600;
      plane.y = 700;
    }
    setApproachSide(state);
  }

  function showBanner(state, text, seconds) {
    state.banner = text;
    state.bannerTimer = seconds;
  }

  function showMessage(state, text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function finishMission(state) {
    const mission = state.mission;
    const timeBonus = Math.max(0, Math.round((mission.mission.parSeconds - mission.missionTime) * 5));
    const fuelBonus = Math.round(state.plane.fuel * 2);
    state.score += timeBonus + fuelBonus;
    mission.timeBonus = timeBonus;
    state.lastMission = {
      name: mission.mission.name,
      timeBonus,
      fuelBonus,
      ringsPassed: mission.ringsPassed,
      ringsTotal: mission.rings.length,
      landingsDone: mission.landingsDone,
      score: state.score,
    };
    if (mission.index + 1 >= MISSIONS.length) {
      state.campaignDone = true;
      state.status = 'campaign';
      showBanner(state, 'CAMPAIGN COMPLETE', 6);
      return EVENT_MISSION | EVENT_OVER;
    }
    const next = buildMission(mission.index + 1);
    next.missionTime = 0;
    state.mission = next;
    state.plane = createPlane();
    state.plane.fuel = MISSIONS[next.index].fuelStart;
    setApproachSide(state);
    state.status = 'flying';
    showBanner(state, `MISSION ${next.index + 1}: ${next.mission.name.toUpperCase()}`, 4);
    showMessage(state, next.mission.brief, 6);
    return EVENT_MISSION;
  }

  function crash(state) {
    state.lives -= 1;
    state.crashTimer = 1.6;
    state.status = 'crashed';
    state.plane.speedKts = 0;
    if (state.lives <= 0) {
      state.status = 'over';
      return EVENT_CRASH | EVENT_OVER;
    }
    return EVENT_CRASH;
  }

  function step(dt, stick, windNow) {
    const state = world.state;
    if (state.status === 'over' || state.status === 'campaign') return EVENT_NONE;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    state.totalTime += dt;
    for (const ring of state.mission.rings) if (ring.flash > 0) ring.flash -= dt;

    // A crash freezes the world for a beat, then the pilot climbs back in.
    if (state.status === 'crashed') {
      state.crashTimer -= dt;
      if (state.crashTimer <= 0) {
        respawn(state);
        state.status = 'flying';
        showBanner(state, 'BACK IN THE AIR', 2.5);
      }
      return EVENT_NONE;
    }

    const plane = state.plane;
    const mission = state.mission;
    mission.missionTime += dt;

    // On the ground the plane rolls along the runway; lift-off needs speed and pull.
    if (plane.onGround) {
      const groundHeight = heightAt(plane.x, plane.z);
      plane.y = Math.max(groundHeight, runwayAt(plane.x, plane.z)?.height ?? groundHeight);
      if (plane.speedKts >= 100 && stick.pitch > 0.05) {
        plane.onGround = false;
        // Rotate at once: the wing needs pitch now, not after the stick ramps up.
        plane.pitch = Math.max(plane.pitch, 0.2);
        showMessage(state, 'Airborne — gear up, fly the course.', 3);
      }
    }

    // A completed landing holds the plane for a refuel beat, then it rolls again.
    if (state.groundStop > 0) {
      state.groundStop -= dt;
      plane.throttle = 0;
      plane.speedKts = Math.max(0, plane.speedKts - 30 * dt);
      if (state.groundStop <= 0) {
        plane.throttle = 0.8;
        showMessage(state, 'Rolling again — throttle is yours.', 3);
      }
      return EVENT_NONE;
    }

    stepPlane(plane, stick, windNow, dt);

    // The sea and the hills end a flight that gets too low: the plane crashes
    // when the ground itself rises past it, not when it merely skims close —
    // a fresh lift-off sits exactly at runway height and must not count.
    const ground = heightAt(plane.x, plane.z);
    if (!plane.onGround && plane.y < ground - 1) return crash(state);
    if (!plane.onGround && ground <= 0 && plane.y <= PLANE.minSeaClearance) return crash(state);
    if (plane.y <= 0) return crash(state);

    let events = EVENT_NONE;
    const runway = runwayAt(plane.x, plane.z);
    if (runway && !plane.onGround && plane.y <= runway.height + 10 && plane.y >= runway.height - 4) {
      const gentle = plane.verticalSpeedFps >= -LANDING.maxSinkFps;
      const slow = plane.speedKts <= LANDING.maxSpeedKts;
      const level = Math.abs(plane.bank) <= LANDING.maxBank;
      // A plane climbing away from the runway at +28 ft/s has just taken off,
      // not landed: a touchdown must be a descent, however gentle.
      const descending = plane.verticalSpeedFps <= 1;
      const wanted = legRunway(mission.mission, mission.leg);
      if (gentle && slow && level && descending) {
        if (mission.mission.id === 'island-hop' && runway.island === wanted.island) {
          plane.onGround = true;
          plane.y = runway.height;
          plane.speedKts = Math.min(plane.speedKts, 90);
          state.score += LANDING.points;
          mission.landingsDone += 1;
          events |= EVENT_LANDED | EVENT_TOUCHDOWN;
          if (mission.leg >= 2) {
            showBanner(state, 'HOME — WHEELS DOWN', 3);
            return events | finishMission(state);
          }
          mission.leg += 1;
          plane.fuel = 100;
          state.groundStop = 2.5;
          setApproachSide(state);
          showBanner(state, `LANDED — ${runway.island.toUpperCase()}`, 3);
          showMessage(state, `Next: ${legRunway(mission.mission, mission.leg).island === 'home' ? 'home' : 'Pulau ' + legRunway(mission.mission, mission.leg).island} runway.`, 5);
          return events;
        }
        if (mission.mission.id === 'storm-courier' && runway.island === 'home' && mission.ringsPassed >= mission.rings.length) {
          plane.onGround = true;
          plane.y = runway.height;
          plane.speedKts = Math.min(plane.speedKts, 90);
          state.score += LANDING.points;
          mission.landingsDone += 1;
          events |= EVENT_LANDED | EVENT_TOUCHDOWN;
          showBanner(state, 'HOME — WHEELS DOWN', 3);
          return events | finishMission(state);
        }
        // Any other gentle touchdown on a runway is a pit stop: fuel back to
        // full, a short pause, then rolling again. It never ends a ring mission.
        plane.onGround = true;
        plane.y = runway.height;
        plane.speedKts = Math.min(plane.speedKts, 90);
        plane.fuel = 100;
        state.groundStop = 2;
        events |= EVENT_TOUCHDOWN;
        showBanner(state, 'PIT STOP — REFUELLED', 2.5);
        return events;
      }
      if (plane.y <= runway.height + 10 && !gentle) return crash(state);
    }

    // Rings: close enough to the centre as the plane passes is a hit; sailing past
    // one by 500 ft leaves it missed and grey.
    for (const ring of mission.rings) {
      if (ring.passed || ring.missed) continue;
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      const dz = plane.z - ring.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (distance < ring.radius) {
        ring.passed = true;
        ring.flash = 1.2;
        mission.ringsPassed += 1;
        const perfect = distance < RING.perfectRadius;
        state.score += RING.points + (perfect ? RING.perfectBonus : 0);
        if (ring.fuel) {
          plane.fuel = Math.min(100, plane.fuel + PLANE.fuelRing);
          state.score += 25;
          showMessage(state, perfect ? 'PERFECT — fuel +30' : 'Fuel ring — tank +30', 2.5);
          events |= EVENT_FUEL;
        } else {
          showMessage(state, perfect ? 'PERFECT RING +150' : `Ring ${mission.ringsPassed} of ${mission.rings.length}  +100`, 2);
        }
        events |= EVENT_RING;
      } else if (dz > 500) {
        ring.missed = true;
        ring.flash = 1.2;
        showMessage(state, 'Ring missed — keep the course in sight.', 2.5);
      }
    }

    const total = mission.rings.length;
    if (total > 0 && mission.ringsPassed >= total && !mission.courseClear) {
      mission.courseClear = true;
      if (mission.mission.id === 'storm-courier') {
        showBanner(state, 'COURSE CLEAR — BRING HER HOME', 4);
        showMessage(state, 'All rings threaded. Land on the home runway to finish the sortie.', 6);
        // The courier is north of home when the course clears: lock the
        // approach from the north, so the landing is a short final and not
        // a thirty-thousand-foot flight back to the other end.
        setApproachSide(state);
      } else {
        showBanner(state, 'COURSE CLEAR', 3);
        return events | finishMission(state);
      }
    }
    return events;
  }

  /** The title screen's slow drift: clouds move, nothing else flies. */
  function attract(dt) {
    const state = world.state;
    state.attractTime += dt;
    for (const cloud of clouds) {
      cloud.x += cloud.drift * dt;
      if (cloud.x > 24000) cloud.x = -24000;
    }
  }

  /** Crosswind now, in feet per second sideways: a base wind plus slow gusts. */
  function windAt(time) {
    const base = world.state.mission.mission.wind;
    return base * (0.7 + 0.5 * Math.sin(time * 0.35) + 0.3 * Math.sin(time * 0.9 + 2));
  }

  reset();
  return {
    // A getter, not a snapshot: reset() replaces the state object, and every
    // reader (the renderer, the shots, the probe) must see the current one.
    get state() {
      return world.state;
    },
    clouds,
    reset,
    step,
    attract,
    windAt,
    buildMission,
  };
}
