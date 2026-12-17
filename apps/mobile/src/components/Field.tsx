import { field } from "@plasmolens/tokens/field";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { glass, useTheme } from "@/lib/theme";

export function Field() {
  const th = useTheme();
  const ink = th.c.accent + (th.scheme === "dark" ? "25" : "22");
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {
          overflow: "hidden",
          backgroundColor: th.c.ground,
          backgroundImage: glass.wash(th.scheme === "dark"),
        },
      ]}
    >
      <View style={{ position: "absolute", top: -72, end: -134 }}>
        <SvgXml xml={field} color={ink} width={306} height={306} />
      </View>
      <View style={{ position: "absolute", bottom: -70, start: -178 }}>
        <SvgXml xml={field} color={ink} width={376} height={376} />
      </View>
    </View>
  );
}
