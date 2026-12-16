// Reanimated needs its native runtime; in Jest the few APIs the app uses are stubbed.
jest.mock("react-native-reanimated", () => {
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (v: unknown) => ({ value: v }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withSpring: (v: unknown) => v,
  };
});
