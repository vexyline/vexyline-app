export const InteractionManager = { runAfterInteractions: (f) => { const p = Promise.resolve().then(f); return { cancel() {}, then: p.then.bind(p) }; } };
export const Platform = { OS: 'android', select: (o) => (o.android ?? o.default) };
export const PixelRatio = { get: () => 1, getFontScale: () => 1 };
export const NativeModules = {};
export const AppRegistry = { registerComponent() {} };
export const LogBox = { ignoreLogs() {} };

// Components the tests never render, but that transitive imports need.
const C = () => null;
export const View = C;
export const Text = C;
export const Pressable = C;
export const Image = C;
export const ScrollView = C;
export const TextInput = C;
export const Switch = C;
export const ActivityIndicator = C;
export const FlatList = C;
export const SectionList = C;
export const Modal = C;
export const Animated = { View: C, Image: C, Text: C, Value: class { constructor(v) { this.v = v; } }, timing: () => ({ start: (cb) => cb?.({ finished: true }) }) };
export const StyleSheet = {
  create: (o) => o, flatten: (o) => o, absoluteFill: {}, hairlineWidth: 1,
};
export const Dimensions = { get: () => ({ width: 390, height: 844 }) };
export const Linking = { openURL: async () => true };
export const Share = { share: async () => ({}) };
export const Keyboard = { dismiss: () => {} };
export const useWindowDimensions = () => ({ width: 390, height: 844 });
export const PanResponder = { create: () => ({ panHandlers: {} }) };
export const Easing = new Proxy({}, { get: () => (x) => x });
export const BackHandler = { addEventListener: () => ({ remove: () => {} }) };
export const AppState = { currentState: 'active', addEventListener: () => ({ remove: () => {} }) };
export const StatusBar = { setHidden() {}, setBarStyle() {}, setTranslucent() {}, setBackgroundColor() {} };
export const Vibration = { vibrate() {}, cancel() {} };

// Round 122: the switch reads the layout direction (src/i18n/rtl.js).
export const I18nManager = { isRTL: false, allowRTL() {}, forceRTL() {}, swapLeftAndRightInRTL() {} };
// Round 139: reduce motion (off in Node).
export const AccessibilityInfo = { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) };
