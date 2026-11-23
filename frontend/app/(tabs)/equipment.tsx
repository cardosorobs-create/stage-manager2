import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { useFetch } from "@/src/hooks";
import { fileUrl } from "@/src/api";
import { usesNativeTabs } from "@/src/navigation";
import { CATEGORIES } from "@/src/categories";
import { Badge, CatIcon, Center, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function Equipment() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const { canEdit } = useAuth();
  const { data, loading, reload } = useFetch<any[]>("/equipment");
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [casesOnly, setCasesOnly] = useState(false);

  const list = useMemo(
    () => (data ?? []).filter((e) => (!casesOnly || e.is_case) && (!cat || e.category === cat) && (!q || `${e.name} ${e.brand} ${e.model}`.toLowerCase().includes(q.toLowerCase()))),
    [data, cat, q, casesOnly],
  );

  return (
    <View style={c.screen}>
      <Header title="Estoque" subtitle={`${data?.length ?? 0} equipamentos no galpão`} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <View style={[c.row, { backgroundColor: colors.surfaceTertiary, borderRadius: 8, paddingHorizontal: 12, height: 44 }]}>
          <Icon name="magnify" color={colors.muted} />
          <TextInput testID="equipment-search-input" value={q} onChangeText={setQ} placeholder="Buscar equipamento" placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.onSurface, fontSize: 15 }} />
        </View>
      </View>
      <Pressable testID="filter-cases" onPress={() => setCasesOnly(!casesOnly)} style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}><Text style={{ color: casesOnly ? colors.brandPrimary : colors.onSurface }}>{casesOnly ? "☑ Somente cases" : "☐ Somente cases"}</Text></Pressable>
      <View style={{ height: 56 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, alignItems: "center" }}>
          {[{ key: null, label: "Todos", icon: "view-grid" }, ...CATEGORIES].map((k) => {
            const active = cat === k.key;
            return (
              <Pressable key={k.label} testID={`category-chip-${k.key ?? "all"}`} onPress={() => setCat(k.key as any)} style={[c.chip, active && c.chipActive]}>
                <Icon name={k.icon} size={16} color={active ? colors.onBrandPrimary : colors.onSurface} />
                <Text style={[c.chipText, active && c.chipTextActive]}>{k.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {loading && !data ? <Center loading /> : (
        <FlatList
          data={list}
          keyExtractor={(i) => i.id}
          onRefresh={reload}
          refreshing={false}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 8, paddingBottom: bottomChrome + 96 }}
          ListEmptyComponent={<Center text="Nenhum equipamento encontrado." />}
          renderItem={({ item }) => {
            const avail = item.quantity - item.in_maintenance;
            return (
              <Pressable testID={`equipment-item-${item.id}`} onPress={() => router.push(`/equipment-form?id=${item.id}`)} style={({ pressed }) => [c.card, c.row, { opacity: pressed ? 0.85 : 1 }]}>
                {item.photo_path ? <Image source={fileUrl(item.photo_path)} style={{ width: 44, height: 44, borderRadius: 8 }} contentFit="cover" /> : <CatIcon category={item.category} size={44} />}
                <View style={{ flex: 1 }}>
                  <Text style={c.strong} numberOfLines={1}>{item.name}</Text>
                  <Text style={c.muted} numberOfLines={1}>{item.is_case ? `CASE • ${(item.case_items ?? []).length} tipos de equipamento` : ([item.brand, item.model].filter(Boolean).join(" • ") || "—")}</Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={c.strong}>{avail}/{item.quantity}</Text>
                  {item.in_maintenance > 0 ? <Badge text={`${item.in_maintenance} manut.`} tone="warning" /> : <Badge text="OK" tone="success" />}
                </View>
              </Pressable>
            );
          }}
        />
      )}
      {canEdit && (
        <Pressable testID="add-equipment-fab" onPress={() => router.push("/equipment-form")} style={[c.fab, { bottom: bottomChrome + 16 }]}>
          <Icon name="plus" size={28} color={colors.onBrandPrimary} />
        </Pressable>
      )}
    </View>
  );
}
