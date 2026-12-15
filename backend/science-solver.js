const MAX_INPUTS = 12;
const GAS_CONSTANT = 8.31446261815324;
const STANDARD_GRAVITY = 9.80665;

function fail(message) {
  const error = new TypeError(message);
  error.statusCode = 400;
  throw error;
}

function numericInputs(input, required) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Science solver inputs must be an object.");
  const keys = Object.keys(input);
  if (keys.length > MAX_INPUTS || keys.some(key => !required.includes(key))) fail("Science solver received an unsupported input field.");
  const values = {};
  for (const key of required) {
    const value = Number(input[key]);
    if (input[key] === undefined || !Number.isFinite(value) || Math.abs(value) > 1e100) {
      fail("Science solver input " + key + " must be a finite number.");
    }
    values[key] = value;
  }
  return values;
}

const FORMULAS = Object.freeze({
  newton_second_law: {
    title: "Newton's second law", inputs: ["massKg", "accelerationMPerS2"], output: "forceN",
    calculate: ({ massKg, accelerationMPerS2 }) => massKg * accelerationMPerS2,
    unit: "N", assumptions: "Classical mechanics; inertial mass and net acceleration in an inertial reference frame."
  },
  kinetic_energy: {
    title: "Kinetic energy", inputs: ["massKg", "velocityMPerS"], output: "energyJ",
    calculate: ({ massKg, velocityMPerS }) => 0.5 * massKg * velocityMPerS ** 2,
    unit: "J", assumptions: "Non-relativistic translational kinetic energy."
  },
  density: {
    title: "Mass density", inputs: ["massKg", "volumeM3"], output: "densityKgPerM3",
    calculate: ({ massKg, volumeM3 }) => massKg / volumeM3,
    unit: "kg/m³", assumptions: "Uniform bulk density; volume must be positive."
  },
  ohms_law: {
    title: "Ohm's law", inputs: ["currentA", "resistanceOhm"], output: "voltageV",
    calculate: ({ currentA, resistanceOhm }) => currentA * resistanceOhm,
    unit: "V", assumptions: "Ohmic component under conditions where resistance is approximately constant."
  },
  electrical_power: {
    title: "Electrical power", inputs: ["voltageV", "currentA"], output: "powerW",
    calculate: ({ voltageV, currentA }) => voltageV * currentA,
    unit: "W", assumptions: "DC or instantaneous voltage-current product; AC real power may require power factor."
  },
  gravitational_potential_energy: {
    title: "Gravitational potential energy", inputs: ["massKg", "heightM"], output: "energyJ",
    calculate: ({ massKg, heightM }) => massKg * STANDARD_GRAVITY * heightM,
    unit: "J", assumptions: "Near Earth's surface with constant standard gravity; reference height is zero."
  },
  ideal_gas: {
    title: "Ideal gas law", inputs: ["amountMol", "temperatureK", "volumeM3"], output: "pressurePa",
    calculate: ({ amountMol, temperatureK, volumeM3 }) => amountMol * GAS_CONSTANT * temperatureK / volumeM3,
    unit: "Pa", assumptions: "Ideal-gas approximation; temperature in kelvin and volume in cubic metres."
  },
  molarity: {
    title: "Molar concentration", inputs: ["amountMol", "volumeL"], output: "concentrationMolPerL",
    calculate: ({ amountMol, volumeL }) => amountMol / volumeL,
    unit: "mol/L", assumptions: "Amount of solute divided by final solution volume in litres."
  }
});

export function listScientificSolvers() {
  return Object.entries(FORMULAS).map(([id, formula]) => ({
    id, title: formula.title, inputs: [...formula.inputs], output: formula.output, unit: formula.unit
  }));
}

export function solveScientificFormula({ formula, inputs } = {}) {
  const definition = FORMULAS[String(formula || "")];
  if (!definition) fail("Unsupported science formula. Request a listed formula ID.");
  const values = numericInputs(inputs, definition.inputs);
  for (const key of definition.inputs) {
    if (["massKg", "volumeM3", "volumeL", "amountMol", "temperatureK", "resistanceOhm"].includes(key) && values[key] <= 0) {
      fail("Science solver input " + key + " must be greater than zero.");
    }
  }
  const result = definition.calculate(values);
  if (!Number.isFinite(result)) fail("Science result is outside the supported numeric range.");
  return {
    kind: "scientific_formula",
    formula,
    title: definition.title,
    inputs: values,
    output: definition.output,
    value: Number(result.toPrecision(12)),
    unit: definition.unit,
    assumptions: definition.assumptions,
    verification: "Deterministic formula evaluation; input measurements and model assumptions are not independently verified."
  };
}
