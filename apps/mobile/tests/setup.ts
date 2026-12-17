// Reanimated needs its native runtime; in Jest the few APIs the app uses are stubbed.
jest.mock("react-native-reanimated", () => {
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    FadeInDown: { duration: () => undefined },
    default: {
      View,
      createAnimatedComponent: (component: unknown) => component,
    },
    useReducedMotion: () => true,
    useSharedValue: (v: unknown) => ({
      value: v,
      set(next: unknown) {
        this.value = next;
      },
    }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withSpring: (v: unknown) => v,
  };
});
