// No file picker in Node: every pick is cancelled (services/workspace/transfer.js).
export const getDocumentAsync = async () => ({ canceled: true, assets: [] });
