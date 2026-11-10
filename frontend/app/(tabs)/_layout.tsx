import { Platform } from "react-native";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { usesNativeTabs } from "@/src/navigation";
import { Icon } from "@/src/ui";
import { useTheme } from "@/src/theme";

const TABS = [
  { name: "index", label: "Painel", sf: "square.grid.2x2.fill", icon: "monitor-dashboard" },
  { name: "agenda", label: "Agenda", sf: "calendar", icon: "calendar-month" },
  { name: "equipment", label: "Estoque", sf: "shippingbox.fill", icon: "package-variant-closed" },
  { name: "chat", label: "Chat", sf: "bubble.left.and.bubble.right.fill", icon: "chat" },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  if (usesNativeTabs) {
    return (
      <NativeTabs tintColor={colors.brandPrimary}>
        {TABS.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={t.sf as any} />
            <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  }
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandPrimary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surfaceSecondary, borderTopColor: colors.border, ...(Platform.OS === "web" ? { height: 64 } : {}) },
        tabBarItemStyle: { alignSelf: "center" },
        tabBarLabelStyle: { fontWeight: "700", fontSize: 11 },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label, tabBarButtonTestID: `tab-${t.name}`, tabBarIcon: ({ color }) => <Icon name={t.icon} size={24} color={color as string} /> }} />
      ))}
    </Tabs>
  );
}
