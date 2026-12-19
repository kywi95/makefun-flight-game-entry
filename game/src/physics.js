// Flight model: throttle, drag, lift, stall, turning, fuel and ground contact.
// One job: advance the aircraft one timestep and report what the ground did.

import { FLIGHT, WARNINGS } from './config.js';
import { heightAt, isOverRunway, runwayLocal } from './world.js';
import { damageHull, setWarning } from './aircraft.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// controls: { pitchStick, rollStick, rudder, throttleDelta, brake }
//   pitchStick +1 = pull back (nose up), rollStick +1 = bank right.
export function stepFlight(plane, controls, dt) {
  const events = [];
  if (plane.warningTimer > 0) plane.warningTimer -= dt;

  // --- Throttle -----------------------------------------------------------
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  const fuelLeft = plane.fuel > 0;
  if (!fuelLeft && plane.throttle > 0) setWarning(plane, 'FUEL EMPTY — GLIDE!', 3);
  const burn = FLIGHT.fuelBurnIdle + (FLIGHT.fuelBurnFull - FLIGHT.fuelBurnIdle) * plane.throttle ** 2;
  plane.fuel = Math.max(0, plane.fuel - burn * dt);
  if (plane.fuel > 0 && plane.fuel < WARNINGS.lowFuel) setWarning(plane, 'LOW FUEL', 1.2);

  // --- Attitude -----------------------------------------------------------
  // Control authority fades at low speed, which is what makes slow flight tense.
  const authority = clamp(plane.speed / 45, 0.25, 1.15);
  const targetBank = controls.rollStick * FLIGHT.maxBank;
  const bankStep = FLIGHT.rollRate * authority * dt;
  plane.bank += clamp(targetBank - plane.bank, -bankStep, bankStep);
  if (Math.abs(controls.rollStick) < 0.05) plane.bank *= Math.max(0, 1 - dt * 0.55);

  const pitchInput = controls.pitchStick * FLIGHT.pitchRate * authority * dt;
  plane.pitch = clamp(plane.pitch + pitchInput, -FLIGHT.maxPitch, FLIGHT.maxPitch);
  if (Math.abs(controls.pitchStick) < 0.05) {
    // Gentle trim back toward level flight when hands are off the stick.
    plane.pitch *= Math.max(0, 1 - dt * 0.35);
  }

  // Banked wings turn the plane; rudder adds a little flat yaw.
  const turnScale = clamp(plane.speed / FLIGHT.cruiseSpeed, 0.35, 1.5);
  plane.heading += Math.sin(plane.bank) * FLIGHT.turnFromBank * turnScale * dt;
  plane.heading += controls.rudder * FLIGHT.rudderRate * authority * dt;

  // --- Speed: engine vs drag vs gravity along the flight path -------------
  const engine = fuelLeft ? plane.throttle * FLIGHT.engineAccel : 0;
  let dragK = FLIGHT.dragBase;
  if (plane.gearDown) dragK += FLIGHT.gearDrag;
  if (plane.flapsDown) dragK += FLIGHT.flapDrag;
  if (controls.brake) dragK += FLIGHT.brakeDrag;
  const drag = dragK * plane.speed * plane.speed;
  const gravityAlongPath = -Math.sin(plane.pitch) * FLIGHT.gravity;
  plane.speed = clamp(plane.speed + (engine - drag + gravityAlongPath) * dt, FLIGHT.minSpeed, FLIGHT.maxSpeed);

  // --- Lift and stall ------------------------------------------------------
  const stallAt = FLIGHT.stallSpeed * (plane.flapsDown ? 0.78 : 1) * (1 + Math.abs(Math.sin(plane.bank)) * 0.35);
  plane.stalled = plane.speed < stallAt && !plane.onGround;
  let sink = 0;
  if (plane.stalled) {
    sink = (stallAt - plane.speed) * 0.55 + 4;
    plane.pitch = clamp(plane.pitch - dt * 0.55, -FLIGHT.maxPitch, FLIGHT.maxPitch);
    setWarning(plane, 'STALL — NOSE DOWN, ADD POWER', 1.2);
  }

  // --- Move ----------------------------------------------------------------
  const cp = Math.cos(plane.pitch);
  const vx = Math.sin(plane.heading) * cp * plane.speed;
  const vz = Math.cos(plane.heading) * cp * plane.speed;
  const vy = Math.sin(plane.pitch) * plane.speed - sink;
  plane.verticalSpeed = vy;
  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.y += vy * dt;
  plane.propAngle += dt * (6 + plane.throttle * 46) * (fuelLeft ? 1 : 0.25);

  // Soft world edge and ceiling: nudge, never a wall.
  const distHome = Math.hypot(plane.x, plane.z);
  if (distHome > FLIGHT.worldRadius) {
    setWarning(plane, 'TURN BACK — OPEN OCEAN', 1.5);
    plane.x *= FLIGHT.worldRadius / distHome;
    plane.z *= FLIGHT.worldRadius / distHome;
  }
  if (plane.y > FLIGHT.ceiling) {
    plane.y = FLIGHT.ceiling;
    if (plane.pitch > 0) plane.pitch *= 0.9;
  }

  // --- Ground contact --------------------------------------------------------
  const ground = Math.max(0, heightAt(plane.x, plane.z));
  plane.onGround = false;
  if (plane.y <= ground + 1.6) {
    const runway = isOverRunway(plane.x, plane.z);
    const impact = -vy;
    plane.y = ground + 1.6;
    if (runway && plane.gearDown && impact < 7 && Math.abs(plane.bank) < 0.35) {
      // A landing. Grade it by sink rate, centreline and heading alignment.
      const { across } = runwayLocal(runway, plane.x, plane.z);
      let headingOff = Math.abs(((plane.heading - runway.heading) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      headingOff = Math.min(headingOff, Math.abs(Math.PI - headingOff));
      const quality = clamp(
        1 - impact / 9 - Math.abs(across) / (runway.width * 1.4) - headingOff / 1.6,
        0, 1,
      );
      plane.onGround = true;
      plane.pitch *= Math.max(0, 1 - dt * 3);
      plane.bank *= Math.max(0, 1 - dt * 3);
      plane.speed = Math.max(0, plane.speed - dt * (controls.brake ? 16 : 6));
      events.push({ type: 'touchdown', runway, quality, impact, across });
      if (impact > 4.2) damageHull(plane, (impact - 4.2) * 6, 'HARD LANDING');
    } else if (ground <= 0.5 && impact < 5 && plane.gearDown === false) {
      // Belly ditching on the lagoon: survivable, slow, embarrassing.
      plane.onGround = true;
      plane.speed = Math.max(0, plane.speed - dt * 22);
      events.push({ type: 'ditch', impact });
      damageHull(plane, dt * 3, 'DITCHED IN THE LAGOON');
    } else {
      // Terrain strike.
      const severity = impact * 7 + plane.speed * 0.55 + (plane.gearDown ? 0 : 14);
      const destroyed = damageHull(plane, severity, runway && !plane.gearDown ? 'GEAR UP!' : 'TERRAIN STRIKE');
      events.push({ type: 'crash', impact, destroyed, runway: runway?.name ?? null });
      plane.speed *= 0.25;
      plane.y = ground + 3;
      plane.pitch = Math.max(plane.pitch, 0.12);
    }
  }
  return events;
}

// Can this touchdown count as a finished landing for a mission?
export function landingCounts(plane, event) {
  return event.type === 'touchdown' && event.quality > 0.18 && plane.speed < 46;
}
