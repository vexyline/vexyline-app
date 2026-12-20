// UI packages the tests never render: icons, gestures, animation, clipboard.
import { createContext } from 'react';
const noop = () => null;
export const Feather = noop;
export const MaterialCommunityIcons = noop;
export const Ionicons = noop;
export const Gesture = new Proxy({}, { get: () => () => new Proxy({}, { get: () => () => ({}) }) });
export const GestureDetector = noop;
export const ScrollView = noop;
export const GestureHandlerRootView = ({ children }) => children;
export const useSharedValue = (v) => ({ value: v });
export const makeMutable = (v) => ({ value: v });
export const useAnimatedStyle = () => ({});
export const withSpring = (v) => v;
export const withTiming = (v) => v;
export const withSequence = (...a) => a[a.length - 1];
export const withDelay = (_d, v) => v;
export const setStringAsync = async () => true;
export default { Feather, Gesture, GestureDetector, ScrollView, createAnimatedComponent: () => noop, View: noop, Image: noop, Text: noop };

// Navigation / safe-area, for UI modules pulled in transitively.
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });
export const SafeAreaProvider = ({ children }) => children;
export const initialWindowMetrics = { insets: { top: 0, bottom: 0, left: 0, right: 0 }, frame: { x: 0, y: 0, width: 400, height: 800 } };
export const useNavigation = () => ({ navigate: () => {}, goBack: () => {}, addListener: () => () => {} });
export const useFocusEffect = () => {};
export const useIsFocused = () => true;
export const NavigationContext = createContext(undefined);
export const useRoute = () => ({ params: {} });
export const cancelAnimation = () => {};
export const interpolate = (v) => v;
export const Extrapolation = { CLAMP: 'clamp' };
export const runOnJS = (f) => f;
export const useSelector = (fn) => { try { return fn({ ui: {}, contacts: { contacts: [] }, notebook: { artifacts: [] } }); } catch { return undefined; } };
export const useDispatch = () => () => {};
export const shallowEqual = (a, b) => a === b;
export const Provider = ({ children }) => children;
export const Easing = new Proxy({}, { get: () => (x) => (typeof x === 'function' ? x : (v) => v) });

// Reanimated: reactions never fire in Node.
export const useAnimatedReaction = () => {};
// Reanimated: derived values evaluate once; frame callbacks never run in Node.
export const useDerivedValue = (fn) => ({ value: fn() });
export const useFrameCallback = () => ({ setActive() {} });
export const useAnimatedScrollHandler = () => () => {};
export const useAnimatedKeyboard = () => ({ height: { value: 0 }, state: { value: 0 } });
export const useComposedEventHandler = () => () => {};
// Layout animations (round 43: NotifyHost reached through a settings screen).
const anim = { duration: () => anim, delay: () => anim, springify: () => anim };
export const FadeIn = anim;
export const FadeOut = anim;
export const LinearTransition = anim;
export const createNavigationContainerRef = () => ({ isReady: () => false, navigate() {}, getRootState: () => null, getCurrentRoute: () => null });
// Round 139: reduce motion (off in Node) and repeating animations.
export const useReducedMotion = () => false;
export const withRepeat = (v) => v;
export const ReduceMotion = { System: 'system', Always: 'always', Never: 'never' };
