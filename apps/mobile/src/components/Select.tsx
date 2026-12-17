// https://reactnative.dev/docs/modal and https://reactnative.dev/docs/accessibility
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";
import { space, useTheme } from "@/lib/theme";
import { Glyph } from "./Icons";
import { Row, Txt } from "./ui";

type Props<T extends string | number> = {
  title: string;
  values: readonly T[];
  current: T;
  onSelect: (v: T) => void;
  label?: (v: T) => string;
  compact?: boolean;
};
export function Select<T extends string | number>({
  title,
  values,
  current,
  onSelect,
  label = String,
  compact,
}: Props<T>) {
  const th = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const { height, fontScale } = useWindowDimensions();
  const rowHeight = Math.max(th.minTarget, Math.ceil(46 * fontScale));
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={title}
        accessibilityValue={{ text: label(current) }}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => ({
          minHeight: th.minTarget,
          flexShrink: 1,
          justifyContent: "center",
          borderRadius: th.radius.well,
          borderWidth: 1,
          borderColor: open ? th.c.accent : th.c.rule,
          paddingHorizontal: compact ? space.sm : space.md,
          paddingVertical: space.sm,
          backgroundColor: pressed ? th.c.tonal : th.c.card,
        })}
      >
        <Row>
          <View style={compact ? undefined : { flex: 1, gap: space.xxs }}>
            {!compact && (
              <Txt v="caption" color={th.c.text2}>
                {title}
              </Txt>
            )}
            <Txt v="subhead" strong>
              {label(current)}
            </Txt>
          </View>
          <Glyph name="chevron-down" size={16} color={th.c.accent} />
        </Row>
      </Pressable>
      {open && (
        <Modal
          visible
          transparent
          onRequestClose={close}
          animationType={reduced ? "none" : "fade"}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: th.c.scrim,
              justifyContent: "flex-end",
            }}
          >
            <Pressable
              accessible={false}
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
            <SafeAreaView
              edges={["bottom", "left", "right"]}
              pointerEvents="box-none"
            >
              <View
                accessibilityViewIsModal
                style={{
                  maxHeight: height * 0.78,
                  alignSelf: "center",
                  width: "94%",
                  maxWidth: 520,
                  marginBottom: space.md,
                  padding: space.md,
                  borderRadius: th.radius.card,
                  backgroundColor: th.c.card,
                  borderColor: th.c.rule,
                  borderWidth: 1,
                }}
              >
                <Row style={{ paddingStart: space.md }}>
                  <Txt
                    v="headline"
                    accessibilityRole="header"
                    style={{ flex: 1 }}
                  >
                    {title}
                  </Txt>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("common.close")}
                    onPress={close}
                    style={{
                      width: th.minTarget,
                      height: th.minTarget,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Glyph name="x" color={th.c.text2} />
                  </Pressable>
                </Row>
                <FlatList
                  initialNumToRender={20}
                  data={values}
                  keyExtractor={String}
                  initialScrollIndex={values.length > 20 ? Math.max(0, values.indexOf(current) - 2) : 0}
                  getItemLayout={(_, i) => ({
                    length: rowHeight,
                    offset: i * rowHeight,
                    index: i,
                  })}
                  renderItem={({ item }) => {
                    const checked = item === current;
                    return (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked }}
                        accessibilityLabel={label(item)}
                        onPress={() => {
                          close();
                          onSelect(item);
                        }}
                        style={({ pressed }) => ({
                          height: rowHeight,
                          borderRadius: th.radius.well,
                          paddingHorizontal: space.md,
                          justifyContent: "center",
                          backgroundColor:
                            checked || pressed ? th.c.tonal : th.c.card,
                        })}
                      >
                        <Row>
                          <Txt
                            v="subhead"
                            style={{ flex: 1 }}
                            strong={checked}
                            color={checked ? th.c.onTonal : th.c.text}
                          >
                            {label(item)}
                          </Txt>
                          {checked && (
                            <Glyph name="check" color={th.c.onTonal} />
                          )}
                        </Row>
                      </Pressable>
                    );
                  }}
                />
              </View>
            </SafeAreaView>
          </View>
        </Modal>
      )}
    </>
  );
}
