// The app reaches this module through src/services/core/native.js, which
// handles a build without it (requireOptionalNativeModule → null).
import { requireOptionalNativeModule } from 'expo-modules-core';

const Native = requireOptionalNativeModule('VexylineCore');
export const available = !!Native?.contract?.();
export const version = () => Native?.version?.() || null;
export const contract = () => Native?.contract?.() ?? null;
/** → JSON string (contract 2), parsed by the caller. */
export const indexSource = (path, source) => (Native ? Native.indexSource(path, source) : Promise.resolve(null));
