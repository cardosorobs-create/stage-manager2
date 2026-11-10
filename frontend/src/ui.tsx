import React from "react";
import { ActivityIndicator, Modal, Pressable, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { makeStyles, useTheme } from "@/src/theme";
import { catOf } from "@/src/categories";

export function Icon({ name, size = 20, color }: { name: string; size?: number; color?: string }) {
  const { colors } = useTheme();
  return <MaterialDesignIcons name={name as any} size={size} color={color ?? colors.onSurface} />;
}

export function CatIcon({ category, size = 40 }: { category?: string; size?: number }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[s.catIcon, { width: size, height: size }]}>
      <Icon name={catOf(category).icon} size={size * 0.55} color={colors.onBrandTertiary} />
    </View>
  );
}

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      {back && (
        <Pressable testID="header-back-button" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={s.iconBtn} hitSlop={8}>
          <Icon name="chevron-left" size={28} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Text style={s.title} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={s.subtitle} numberOfLines={1}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

type BtnProps = { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger" | "ghost"; icon?: string; loading?: boolean; disabled?: boolean; testID: string; style?: ViewStyle };
export function Btn({ title, onPress, variant = "primary", icon, loading, disabled, testID, style }: BtnProps) {
  const s = useStyles();
  const { colors } = useTheme();
  const bg = { primary: colors.brandPrimary, secondary: colors.surfaceTertiary, danger: colors.error, ghost: "transparent" }[variant];
  const fg = { primary: colors.onBrandPrimary, secondary: colors.onSurface, danger: colors.onError, ghost: colors.brandPrimary }[variant];
  return (
    <Pressable testID={testID} disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon && <Icon name={icon} size={18} color={fg} />}
        <Text style={[s.btnText, { color: fg }]}>{title}</Text>
      </>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} {...props} style={[s.input, props.multiline && { minHeight: 88, textAlignVertical: "top" }]} />
    </View>
  );
}

export function Badge({ text, tone = "brand", testID }: { text: string; tone?: "brand" | "success" | "warning" | "error" | "info"; testID?: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  const map = { brand: [colors.brandTertiary, colors.onBrandTertiary], success: [colors.success, colors.onSuccess], warning: [colors.warning, colors.onWarning], error: [colors.error, colors.onError], info: [colors.info, colors.onInfo] }[tone];
  return (
    <View testID={testID} style={[s.badge, { backgroundColor: map[0] }]}>
      <Text style={[s.badgeText, { color: map[1] }]}>{text}</Text>
    </View>
  );
}

export function Center({ loading, text }: { loading?: boolean; text?: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  return <View style={s.center}>{loading ? <ActivityIndicator color={colors.brandPrimary} /> : <Text style={s.subtitle}>{text}</Text>}</View>;
}

export function ConfirmModal({ visible, title, message, onCancel, onConfirm, confirmText = "Confirmar" }: { visible: boolean; title: string; message?: string; onCancel: () => void; onConfirm: () => void; confirmText?: string }) {
  const s = useStyles();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={s.backdrop}>
        <View style={s.modal} testID="confirm-modal">
          <Text style={s.title}>{title}</Text>
          {!!message && <Text style={s.subtitle}>{message}</Text>}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
            <Btn testID="confirm-cancel-button" title="Cancelar" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
            <Btn testID="confirm-ok-button" title={confirmText} variant="danger" onPress={onConfirm} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export const useStyles = makeStyles((c) => ({
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border },
  title: { color: c.onSurface, fontSize: 24, fontWeight: "800", letterSpacing: -0.3 },
  subtitle: { color: c.muted, fontSize: 13, marginTop: 2 },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  btn: { minHeight: 48, borderRadius: 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnText: { fontSize: 15, fontWeight: "700" },
  label: { color: c.muted, fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  input: { backgroundColor: c.surfaceTertiary, color: c.onSurface, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: c.borderStrong },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  catIcon: { borderRadius: 8, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center", padding: 24 },
  modal: { backgroundColor: c.surfaceSecondary, borderRadius: 12, padding: 24, width: "100%", maxWidth: 420, borderWidth: 1, borderColor: c.border },
}));

export const useCommon = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.surface },
  card: { backgroundColor: c.surfaceSecondary, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: c.border },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  h2: { color: c.onSurface, fontSize: 18, fontWeight: "800", marginTop: 8 },
  text: { color: c.onSurfaceSecondary, fontSize: 14 },
  strong: { color: c.onSurface, fontSize: 15, fontWeight: "700" },
  muted: { color: c.muted, fontSize: 12 },
  error: { color: c.error, fontSize: 13 },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surfaceSecondary, flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  chipActive: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  chipText: { color: c.onSurface, fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: c.onBrandPrimary },
  fab: { position: "absolute", right: 16, width: 56, height: 56, borderRadius: 16, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
}));
