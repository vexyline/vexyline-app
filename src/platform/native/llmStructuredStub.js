/**
 * Round 178 — a smaller app on phones. react-native-executorch's index re-exports its structured-output
 * helpers (getStructuredOutputPrompt, fixAndValidateStructuredOutput), and with them zod 4, jsonschema and
 * jsonrepair: about 1 MB of JavaScript in every phone build. Vexyline never asks the on-device model for
 * structured output (tool calls are parsed by src/services/llm), so metro.config.js answers those three
 * imports, from react-native-executorch only and only on phones, with this file. Should those helpers
 * ever be called, they say so instead of failing quietly.
 */
const unavailable = (what) => () => {
  throw new Error(`${what} is not part of the Vexyline app build (structured output from the on-device model is not used)`);
};

// zod/v4 and zod/v4/core: only `instanceof $ZodType`, toJSONSchema and parse are reached, inside those helpers.
export class $ZodType {}
export const toJSONSchema = unavailable('zod.toJSONSchema');
export const parse = unavailable('zod.parse');

// jsonschema
export class Validator {
  validate() { return unavailable('jsonschema.Validator')(); }
}

// jsonrepair
export const jsonrepair = unavailable('jsonrepair');
