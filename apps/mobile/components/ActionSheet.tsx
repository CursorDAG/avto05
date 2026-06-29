import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "../lib/theme";

export type ActionSheetItem = {
  key: string;
  label: string;
  testID?: string;
  destructive?: boolean;
};

export type ActionSheetProps = {
  visible: boolean;
  items: ActionSheetItem[];
  cancelLabel: string;
  onSelect: (key: string) => void;
  onCancel: () => void;
  testID?: string;
};

export function ActionSheet({
  visible,
  items,
  cancelLabel,
  onSelect,
  onCancel,
  testID,
}: ActionSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      testID={testID}
    >
      <Pressable style={styles.backdrop} onPress={onCancel} testID={`${testID ?? "action-sheet"}-backdrop`}>
        <View style={styles.sheet}>
          {items.map((item, idx) => (
            <Pressable
              key={item.key}
              testID={item.testID}
              onPress={() => onSelect(item.key)}
              style={[styles.item, idx > 0 && styles.itemBorder]}
            >
              <Text style={[styles.itemText, item.destructive && styles.destructive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            testID={`${testID ?? "action-sheet"}-cancel`}
            onPress={onCancel}
            style={[styles.item, styles.cancel]}
          >
            <Text style={styles.itemText}>{cancelLabel}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
    padding: spacing[3],
  },
  sheet: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  item: {
    paddingVertical: spacing[4],
    alignItems: "center",
    backgroundColor: colors.bg,
  },
  itemBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  itemText: {
    fontSize: fontSize.base,
    color: colors.text,
  },
  destructive: {
    color: colors.danger,
  },
  cancel: {
    marginTop: spacing[2],
    borderTopWidth: 0,
    borderRadius: radius.lg,
  },
});
