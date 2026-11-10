import { Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { useFetch, fmtRange, ROLE_LABEL } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { Badge, Center, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export function EventCard({ ev, testID }: { ev: any; testID: string }) {
  const c = useCommon();
  const { colors } = useTheme();
  const conflict = ev.conflicts?.length > 0;
  return (
    <Pressable testID={testID} onPress={() => router.push(`/event/${ev.id}`)} style={({ pressed }) => [c.card, { borderLeftWidth: 4, borderLeftColor: conflict ? colors.error : colors.brandPrimary, opacity: pressed ? 0.85 : 1, gap: 6 }]}>
      <View style={[c.row, { justifyContent: "space-between" }]}>
        <Text style={[c.strong, { flex: 1 }]} numberOfLines={1}>{ev.name}</Text>
        {conflict ? <Badge text="Conflito" tone="error" /> : <Badge text={`${ev.items?.length ?? 0} itens`} />}
      </View>
      <View style={c.row}>
        <Icon name="clock-outline" size={14} color={colors.muted} />
        <Text style={c.muted}>{fmtRange(ev.start, ev.end)}</Text>
      </View>
      {!!ev.venue && (
        <View style={c.row}>
          <Icon name="map-marker" size={14} color={colors.muted} />
          <Text style={c.muted} numberOfLines={1}>{ev.venue}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Stat({ label, value, icon, tone, onPress, testID }: any) {
  const c = useCommon();
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} style={[c.card, { flex: 1, minWidth: 140, gap: 4 }]}>
      <Icon name={icon} size={22} color={tone ?? colors.brandPrimary} />
      <Text style={{ color: colors.onSurface, fontSize: 28, fontWeight: "900" }}>{value}</Text>
      <Text style={c.muted}>{label}</Text>
    </Pressable>
  );
}

function Action({ icon, label, onPress, testID }: any) {
  const c = useCommon();
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} style={({ pressed }) => [c.card, c.row, { flex: 1, minWidth: 160, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name={icon} size={22} color={colors.brandPrimary} />
      <Text style={c.strong}>{label}</Text>
    </Pressable>
  );
}

export default function Dashboard() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, company, logout } = useAuth();
  const { data, loading, reload } = useFetch<any>("/dashboard");
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  return (
    <View style={c.screen}>
      <Header
        title={company?.name ?? "Painel"}
        subtitle={`${user?.name} • ${ROLE_LABEL[user?.role ?? "collaborator"]}`}
        right={
          <Pressable testID="logout-button" onPress={logout} hitSlop={8} style={{ padding: 8 }}>
            <Icon name="logout" size={22} color={colors.muted} />
          </Pressable>
        }
      />
      {loading && !data ? <Center loading /> : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: bottomChrome + 24 }} refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={colors.brandPrimary} />}>
          <View style={[c.row, { flexWrap: "wrap" }]}>
            <Stat testID="stat-conflicts" label="Eventos com conflito" value={data?.conflict_events ?? 0} icon="alert-octagon" tone={data?.conflict_events ? colors.error : colors.success} onPress={() => router.push("/agenda")} />
            <Stat testID="stat-maintenance" label="Em manutenção" value={data?.maintenance_open ?? 0} icon="wrench" tone={colors.warning} onPress={() => router.push("/maintenance")} />
            <Stat testID="stat-equipment" label="Equipamentos" value={data?.equipment_count ?? 0} icon="package-variant-closed" onPress={() => router.push("/equipment")} />
            <Stat testID="stat-team" label="Equipe" value={data?.members_count ?? 0} icon="account-group" onPress={() => router.push("/team")} />
          </View>
          <View style={[c.row, { flexWrap: "wrap" }]}>
            <Action testID="open-panel-button" icon="monitor-dashboard" label="Painel do Galpão" onPress={() => router.push("/panel")} />
            <Action testID="open-maintenance-button" icon="wrench" label="Manutenção" onPress={() => router.push("/maintenance")} />
            <Action testID="open-team-button" icon="account-group" label="Equipe" onPress={() => router.push("/team")} />
          </View>
          <View style={{ flexDirection: wide ? "row" : "column", gap: 16 }}>
            <View style={{ flex: wide ? 1 : undefined, gap: 8 }}>
              <Text style={c.h2}>Minhas escalas</Text>
              {data?.mine?.length ? data.mine.map((e: any) => <EventCard key={e.id} ev={e} testID={`my-event-${e.id}`} />) : <Text style={c.muted}>Você não está escalado em eventos futuros.</Text>}
            </View>
            <View style={{ flex: wide ? 1 : undefined, gap: 8 }}>
              <Text style={c.h2}>Próximos eventos</Text>
              {data?.upcoming?.length ? data.upcoming.map((e: any) => <EventCard key={e.id} ev={e} testID={`upcoming-event-${e.id}`} />) : <Text style={c.muted}>Nenhum evento agendado.</Text>}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
