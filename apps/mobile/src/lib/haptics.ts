/** Haptics only for meaningful moments (a result arrives, an error) — Apple "Playing haptics". */
import * as Haptics from "expo-haptics";

export const hapticResult = (borderline: boolean) =>
  void Haptics.notificationAsync(borderline ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
export const hapticError = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
export const hapticTap = () => void Haptics.selectionAsync().catch(() => {});
