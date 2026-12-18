// react-native-executorch for tests: the model catalogue only reads constants.
const any = () => new Proxy({}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 'stub' : any()) });
export const models = any();
export const ResourceFetcher = { listDownloadedFiles: async () => [], listDownloadedModels: async () => [] };
export default {};
