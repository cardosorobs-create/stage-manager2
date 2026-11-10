import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { useFetch, fmtRange } from "@/src/hooks";
import { CatIcon, Center, Header, Icon, useCommon } from "@/src/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function Panel() {
  const c = useCommon();
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cols = width >= 1400 ? 5 : width >= 1100 ? 4 : width >= 800 ? 3 : 2;
  const { data } = useFetch<any>("/dashboard");
  const [evId, setEvId] = useState<string | null>(null);
  const [type, setType] = useState<"out" | "return">("out");
  const [cl, setCl] = useState<any>(null);

  useEffect(() => { if (!evId && data?.upcoming?.length) setEvId(data.upcoming[0].id); }, [data, evId]);
  const load = useCallback(async () => {
    if (!evId) return;
    try { setCl(await api(`/events/${evId}/checklist/${type}`)); } catch {}
  }, [evId, type]);
  useEffect(() => {
    setCl(null);
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const toggle = async (eid: string) => {
    if (!cl?.can_edit) return;
    const items = cl.items.map((i: any) => (i.equipment_id === eid ? { ...i, checked: !i.checked } : i));
    setCl({ ...cl, items });
    await api(`/events/${evId}/checklist/${type}`, "PUT", { finalize: false, items });
  };

  const done = cl?.items.filter((i: any) => i.checked).length ?? 0;
  const total = cl?.items.length ?? 0;
  const ev = data?.upcoming?.find((e: any) => e.id === evId);

  return (
    <View style={c.screen}>
      <Header back title="Painel do Galpão" subtitle="Conferência de carga em tempo real" />
      <View style={{ height: 56 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, alignItems: "center" }}>
          {(data?.upcoming ?? []).map((e: any) => (
            <Pressable key={e.id} testID={`panel-event-${e.id}`} onPress={() => setEvId(e.id)} style={[c.chip, evId === e.id && c.chipActive]}>
              <Text style={[c.chipText, evId === e.id && c.chipTextActive]}>{e.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {!data ? <Center loading /> : !ev ? <Center text="Nenhum evento futuro para conferir." /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }}>
          <View style={[c.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
            <View style={{ flex: 1, minWidth: 260 }}>
              <Text style={s.evName}>{ev.name}</Text>
              <Text style={c.muted}>{fmtRange(ev.start, ev.end)} {ev.venue ? `• ${ev.venue}` : ""}</Text>
            </View>
            <View style={c.row}>
              {(["out", "return"] as const).map((t) => (
                <Pressable key={t} testID={`panel-type-${t}`} onPress={() => setType(t)} style={[c.chip, type === t && c.chipActive, { height: 44, paddingHorizontal: 16 }]}>
                  <Icon name={t === "out" ? "truck" : "home-import-outline"} size={18} color={type === t ? colors.onBrandPrimary : colors.onSurface} />
                  <Text style={[c.chipText, type === t && c.chipTextActive]}>{t === "out" ? "Saída" : "Retorno"}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View>
            <View style={[c.row, { justifyContent: "space-between", marginBottom: 8 }]}>
              <Text testID="panel-progress" style={s.progressText}>{done}/{total} conferidos</Text>
              {cl?.status === "done" && <Text style={[c.strong, { color: colors.success }]}>FINALIZADO</Text>}
            </View>
            <View style={s.bar}><View style={[s.fill, { width: `${total ? (done / total) * 100 : 0}%`, backgroundColor: done === total && total ? colors.success : colors.brandPrimary }]} /></View>
          </View>
          {!cl ? <Center loading /> : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
              {cl.items.map((i: any) => (
                <View key={i.equipment_id} style={{ width: `${100 / cols}%`, padding: 6 }}>
                  <Pressable testID={`panel-item-${i.equipment_id}`} onPress={() => toggle(i.equipment_id)} style={({ pressed }) => [s.tile, i.checked && s.tileOn, i.damaged && { borderColor: colors.warning }, { opacity: pressed ? 0.8 : 1 }]}>
                    <View style={[c.row, { justifyContent: "space-between" }]}>
                      <CatIcon category={i.category} size={44} />
                      <Icon name={i.checked ? "check-circle" : "checkbox-blank-circle-outline"} size={32} color={i.checked ? colors.success : colors.borderStrong} />
                    </View>
                    <Text style={s.tileName} numberOfLines={2}>{i.name}</Text>
                    <Text style={s.qty}>x{i.quantity}</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          {cl && !cl.can_edit && cl.status !== "done" && <Text style={c.muted}>Somente leitura: apenas o responsável pela carga ou admin/gerente pode marcar.</Text>}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  evName: { color: c.onSurface, fontSize: 30, fontWeight: "900" },
  progressText: { color: c.onSurface, fontSize: 22, fontWeight: "800" },
  bar: { height: 12, borderRadius: 6, backgroundColor: c.surfaceTertiary, overflow: "hidden" },
  fill: { height: "100%" },
  tile: { backgroundColor: c.surfaceSecondary, borderRadius: 12, padding: 16, borderWidth: 2, borderColor: c.border, gap: 8, minHeight: 150 },
  tileOn: { borderColor: c.success, backgroundColor: c.surfaceTertiary },
  tileName: { color: c.onSurface, fontSize: 18, fontWeight: "800" },
  qty: { color: c.brandPrimary, fontSize: 26, fontWeight: "900" },
}));
