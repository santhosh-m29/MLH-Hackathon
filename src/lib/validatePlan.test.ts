import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canOpenPlanInAR,
  validatePlan,
} from "./validatePlan.ts";

const validRoom = {
  floorHeight: 3.0,
  floors: 1,
  walls: [
    { start: [0, 0], end: [4, 0], thickness: 0.2 },
    { start: [4, 0], end: [4, 3], thickness: 0.2 },
    { start: [4, 3], end: [0, 3], thickness: 0.2 },
    { start: [0, 3], end: [0, 0], thickness: 0.2 },
  ],
  warnings: [],
};

describe("validatePlan", () => {
  it("accepts a valid floor plan matching the exact output shape", () => {
    const result = validatePlan(validRoom);
    assert.equal(result.valid, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.plan, validRoom);
    assert.equal(canOpenPlanInAR(result.plan), true);
  });

  it("allows empty walls when a warning explains why and blocks AR", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 1,
      walls: [],
      warnings: ["No usable dimensions or scale found on the image."],
    });
    assert.equal(result.valid, true);
    assert.equal(result.plan?.walls.length, 0);
    assert.deepEqual(result.plan?.warnings, [
      "No usable dimensions or scale found on the image.",
    ]);
    assert.equal(canOpenPlanInAR(result.plan), false);
  });

  it("rejects empty walls with no warning", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 1,
      walls: [],
      warnings: [],
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("Empty walls")));
  });

  it("rejects empty walls with whitespace-only warnings", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 1,
      walls: [],
      warnings: ["   "],
    });
    assert.equal(result.valid, false);
  });

  it("snaps endpoints within 0.05 m", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 2,
      walls: [
        { start: [0, 0], end: [4.0, 0.0], thickness: 0.23 },
        { start: [4.03, 0.02], end: [4.0, 3.0], thickness: 0.23 },
      ],
      warnings: ["Assumed 0.23 m wall thickness."],
    });
    assert.equal(result.valid, true);
    assert.deepEqual(result.plan?.walls[1].start, [4, 0]);
  });

  it("rejects non-finite numbers", () => {
    assert.equal(
      validatePlan({ ...validRoom, floorHeight: Number.NaN }).valid,
      false
    );
    assert.equal(
      validatePlan({ ...validRoom, floorHeight: Number.POSITIVE_INFINITY }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [Number.NEGATIVE_INFINITY, 0], end: [4, 0], thickness: 0.2 }],
      }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [4, 0], thickness: Number.NaN }],
      }).valid,
      false
    );
  });

  it("rejects negative coordinates", () => {
    const result = validatePlan({
      ...validRoom,
      walls: [{ start: [-0.1, 0], end: [4, 0], thickness: 0.2 }],
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("non-negative")));
  });

  it("rejects values over 200 m", () => {
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [200.01, 0], thickness: 0.2 }],
      }).valid,
      false
    );
    assert.equal(validatePlan({ ...validRoom, floorHeight: 201 }).valid, false);
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [4, 0], thickness: 205 }],
      }).valid,
      false
    );
  });

  it("rejects zero-length walls (exact and collapsed by snapping)", () => {
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [1, 1], end: [1, 1], thickness: 0.2 }],
      }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [1, 1], end: [1.02, 1.01], thickness: 0.2 }],
      }).valid,
      false
    );
  });

  it("rejects thickness, floorHeight, or floors <= 0 and non-integer floors", () => {
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [4, 0], thickness: 0 }],
      }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [4, 0], thickness: -0.2 }],
      }).valid,
      false
    );
    assert.equal(validatePlan({ ...validRoom, floorHeight: 0 }).valid, false);
    assert.equal(validatePlan({ ...validRoom, floorHeight: -3 }).valid, false);
    assert.equal(validatePlan({ ...validRoom, floors: 0 }).valid, false);
    assert.equal(validatePlan({ ...validRoom, floors: -1 }).valid, false);
    assert.equal(validatePlan({ ...validRoom, floors: 1.5 }).valid, false);
  });

  it("rejects non-object inputs and extra unknown keys", () => {
    assert.equal(validatePlan(null).valid, false);
    assert.equal(validatePlan("not an object").valid, false);
    assert.equal(
      validatePlan({ ...validRoom, extraField: true }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validRoom,
        walls: [{ start: [0, 0], end: [4, 0], thickness: 0.2, height: 3 }],
      }).valid,
      false
    );
  });
});
