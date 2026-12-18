// No native modules in Node: requireOptionalNativeModule → null (a build
// without the module), which the JS wrappers must handle safely.
export const requireOptionalNativeModule = () => null;
export const requireNativeModule = () => { throw new Error('native module unavailable in tests'); };
export const Platform = { OS: 'android' };
export class CodedError extends Error {}
export class UnavailabilityError extends Error {}
export const uuid = () => 'test-uuid';
export class LegacyEventEmitter { addListener() { return { remove() {} }; } }
