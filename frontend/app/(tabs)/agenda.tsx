import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { useFetch, dayKey } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { Header, Icon, useCommon } from "@/src/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { EventCard } from "./index";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WD = ["D", "S", "T", "Q", "Q", "S", "S"];

export default function Agenda() {
  const c = useCommon();
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const { canEdit } = useAuth();
  const { data } = useFetch<any[]>("/events");
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(dayKey(new Date()));

  const byDay = useMemo(() => {
    const m: Record<string, any[]> = {};
    (data ?? []).forEach((e) => {
      const d = new Date(e.start); d.setHours(0, 0, 0, 0);
      const end = new Date(e.end);
      while (d <= end) { (m[dayKey(d)] ??= []).push(e); d.setDate(d.getDate() + 1); }
    });
    return m;
  }, [data]);

  const cells = useMemo(() => {
    const first = month.getDay();
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  }, [month]);

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const today = dayKey(new Date());
  const list = byDay[sel] ?? [];

  return (
    <View style={c.screen}>
      <Header title="Agenda" subtitle="Eventos e alocação de equipamentos" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: bottomChrome + 96, maxWidth: 900, width: "100%", alignSelf: "center" }}>
        <View style={c.card}>
          <View style={[c.row, { justifyContent: "space-between", marginBottom: 8 }]}>
            <Pressable testID="calendar-prev-month" onPress={() => shift(-1)} style={s.nav}><Icon name="chevron-left" size={26} /></Pressable>
            <Text testID="calendar-month-label" style={c.strong}>{MONTHS[month.getMonth()]} {month.getFullYear()}</Text>
            <Pressable testID="calendar-next-month" onPress={() => shift(1)} style={s.nav}><Icon name="chevron-right" size={26} /></Pressable>
          </View>
          <View style={s.grid}>
            {WD.map((w, i) => <Text key={i} style={[s.cell, s.wd]}>{w}</Text>)}
            {cells.map((d, i) => {
              if (!d) return <View key={i} style={s.cell} />;
              const k = dayKey(d);
              const evs = byDay[k] ?? [];
              const conflict = evs.some((e) => e.conflicts?.length);
              const active = k === sel;
              return (
                <Pressable key={i} testID={`calendar-day-${k}`} onPress={() => setSel(k)} style={s.cell}>
                  <View style={[s.day, active && { backgroundColor: colors.brandPrimary }, !active && k === today && { borderWidth: 1, borderColor: colors.brandPrimary }]}>
                    <Text style={[s.dayText, active && { color: colors.onBrandPrimary }]}>{d.getDate()}</Text>
                  </View>
                  {evs.length > 0 && <View style={[s.dot, { backgroundColor: conflict ? colors.error : colors.brandSecondary }]} />}
                </Pressable>
              );
            })}
          </View>
          <View style={[c.row, { marginTop: 8 }]}>
            <View style={[s.dot, { backgroundColor: colors.brandSecondary }]} /><Text style={c.muted}>Evento</Text>
            <View style={[s.dot, { backgroundColor: colors.error }]} /><Text style={c.muted}>Equipamento em conflito</Text>
          </View>
        </View>
        <Text style={c.h2}>{sel.split("-").reverse().join("/")}</Text>
        {list.length ? list.map((e) => <EventCard key={e.id} ev={e} testID={`agenda-event-${e.id}`} />) : <Text style={c.muted}>Nenhum evento neste dia.</Text>}
      </ScrollView>
      {canEdit && (
        <Pressable testID="add-event-fab" onPress={() => router.push(`/event-form?date=${sel}`)} style={[c.fab, { bottom: bottomChrome + 16 }]}>
          <Icon name="plus" size={28} color={colors.onBrandPrimary} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  nav: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, height: 48, alignItems: "center", justifyContent: "center" },
  wd: { color: c.muted, fontWeight: "700", fontSize: 12, textAlign: "center", lineHeight: 48 },
  day: { width: 36, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  dayText: { color: c.onSurface, fontWeight: "700" },
  dot: { width: 8, height: 8, borderRadius: 4 },
}));
