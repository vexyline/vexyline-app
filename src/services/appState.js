/**
 * The store for services that must read or change app state without a React
 * tree: the artifact tools (catalogue, read, diff edit). RootNavigator calls
 * configureAppState(store) once, beside configureRegistry.
 */
let store = null;
export function configureAppState(s) { store = s; }
export const appGetState = () => (store ? store.getState() : {});
export const appDispatchAction = (a) => store?.dispatch(a);
