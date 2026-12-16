// https://reactnative.dev/docs/appearance — applies to native chrome and useColorScheme.
// https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/ — local preference, available before first render.
import { File, Paths } from "expo-file-system";
import { Appearance } from "react-native";

const file = new File(Paths.document, "appearance.txt");
export type Mode = "auto" | "light" | "dark";
export function readMode(): Mode {
  try {
    const mode = file.exists && file.textSync();
    if (mode === "light" || mode === "dark") return mode;
  } catch {
    /* missing or unreadable preference */
  }
  return "auto";
}

export function setMode(mode: Mode) {
  Appearance.setColorScheme(mode);
  try {
    if (!file.exists) file.create();
    file.writeSync(mode);
  } catch {
    return false;
  }
  return true;
}

const initial = readMode();
if (initial !== "auto") Appearance.setColorScheme(initial);
