import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOpenPlanInAR, validatePlan } from "./validatePlan.ts";

const validPlan = {
  floorHeight: 3.0,
  floors: 2,
  walls: [
    { id: "w1", type: "exterior", start: [0, 0], end: [6, 0], thickness: 0.23 },
    { id: "w2", type: "exterior", start: [6, 0], end: [6, 4], thickness: 0.23 },
    { id: "w3", type: "exterior", start: [6, 4], end: [0, 4], thickness: 0.23 },
    { id: "w4", type: "exterior", start: [0, 4], end: [0, 0], thickness: 0.23 },
    { id: "w5", type: "interior", start: [3.5, 0], end: [3.5, 4], thickness: 0.115 },
  ],
  openings: [
    { wallId: "w1", type: "door", offset: 1.2, width: 1.0, height: 2.1, sill: 0 },
    { wallId: "w1", type: "window", offset: 4.1, width: 1.2, height: 1.2, sill: 0.9 },
  ],
  rooms: [
    { name: "Living Room", center: [1.75, 2.0] },
    { name: "Bedroom", center: [4.75, 2.0] },
  ],
  warnings: [],
};

describe("validatePlan", () => {
  it("accepts a valid floor plan with walls, openings, and rooms", () => {
    const result = validatePlan(validPlan);
    assert.equal(result.valid, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.plan, validPlan);
    assert.equal(canOpenPlanInAR(result.plan), true);
  });

  it("allows empty walls when a warning explains why and blocks AR", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 1,
      walls: [],
      openings: [],
      rooms: [],
      warnings: ["No usable dimensions or scale found on the image."],
    });
    assert.equal(result.valid, true);
    assert.equal(result.plan?.walls.length, 0);
    assert.deepEqual(result.plan?.warnings, [
      "No usable dimensions or scale found on the image.",
    ]);
    assert.equal(canOpenPlanInAR(result.plan), false);
  });

  it("rejects empty walls with no warning or whitespace-only warnings", () => {
    assert.equal(
      validatePlan({ floorHeight: 3.0, floors: 1, walls: [], warnings: [] }).valid,
      false
    );
    assert.equal(
      validatePlan({ floorHeight: 3.0, floors: 1, walls: [], warnings: ["   "] }).valid,
      false
    );
  });

  it("snaps endpoints within 0.05 m", () => {
    const result = validatePlan({
      floorHeight: 3.0,
      floors: 1,
      walls: [
        { id: "w1", type: "exterior", start: [0, 0], end: [4.0, 0.0], thickness: 0.23 },
        { id: "w2", type: "exterior", start: [4.03, 0.02], end: [4.0, 3.0], thickness: 0.23 },
      ],
      warnings: [],
    });
    assert.equal(result.valid, true);
    assert.deepEqual(result.plan?.walls[1].start, [4, 0]);
  });

  it("rejects non-finite numbers", () => {
    assert.equal(validatePlan({ ...validPlan, floorHeight: Number.NaN }).valid, false);
    assert.equal(
      validatePlan({ ...validPlan, floorHeight: Number.POSITIVE_INFINITY }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          {
            id: "w1",
            type: "exterior",
            start: [Number.NEGATIVE_INFINITY, 0],
            end: [4, 0],
            thickness: 0.23,
          },
        ],
      }).valid,
      false
    );
  });

  it("rejects negative coordinates", () => {
    const result = validatePlan({
      ...validPlan,
      walls: [
        { id: "w1", type: "exterior", start: [-0.1, 0], end: [4, 0], thickness: 0.23 },
      ],
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes("non-negative")));
  });

  it("rejects values over 200 m", () => {
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [0, 0], end: [200.01, 0], thickness: 0.23 },
        ],
      }).valid,
      false
    );
    assert.equal(validatePlan({ ...validPlan, floorHeight: 201 }).valid, false);
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [0, 0], end: [4, 0], thickness: 205 },
        ],
      }).valid,
      false
    );
  });

  it("rejects zero-length walls (exact and collapsed by snapping)", () => {
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [1, 1], end: [1, 1], thickness: 0.23 },
        ],
      }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [1, 1], end: [1.02, 1.01], thickness: 0.23 },
        ],
      }).valid,
      false
    );
  });

  it("rejects thickness, floorHeight, or floors <= 0 and non-integer floors", () => {
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [0, 0], end: [4, 0], thickness: 0 },
        ],
      }).valid,
      false
    );
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [0, 0], end: [4, 0], thickness: -0.2 },
        ],
      }).valid,
      false
    );
    assert.equal(validatePlan({ ...validPlan, floorHeight: 0 }).valid, false);
    assert.equal(validatePlan({ ...validPlan, floorHeight: -3 }).valid, false);
    assert.equal(validatePlan({ ...validPlan, floors: 0 }).valid, false);
    assert.equal(validatePlan({ ...validPlan, floors: -1 }).valid, false);
    assert.equal(validatePlan({ ...validPlan, floors: 1.5 }).valid, false);
  });

  it("drops invalid openings with warnings while preserving valid walls", () => {
    const result = validatePlan({
      ...validPlan,
      openings: [
        { wallId: "unknown", type: "door", offset: 0, width: 1, height: 2.1, sill: 0 },
        { wallId: "w1", type: "door", offset: 1, width: 1, height: 2.1, sill: 0 },
        { wallId: "w1", type: "door", offset: 1.5, width: 1, height: 2.1, sill: 0 },
      ],
    });
    assert.equal(result.valid, true);
    assert.equal(result.plan?.openings.length, 1);
    assert.ok((result.plan?.warnings.length ?? 0) >= 2);
  });

  it("rejects non-object inputs and duplicate wall IDs", () => {
    assert.equal(validatePlan(null).valid, false);
    assert.equal(validatePlan("not an object").valid, false);
    assert.equal(
      validatePlan({
        ...validPlan,
        walls: [
          { id: "w1", type: "exterior", start: [0, 0], end: [4, 0], thickness: 0.23 },
          { id: "w1", type: "exterior", start: [4, 0], end: [4, 3], thickness: 0.23 },
        ],
      }).valid,
      false
    );
  });
});
