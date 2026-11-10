import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useFetch, fmtDate } from "@/src/hooks";
import { Badge, Btn, CatIcon, Center, Header, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function Maintenance() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { canEdit } = useAuth();
  const [status, setStatus] = useState("open");
  const { data, loading, reload } = useFetch<any[]>(`/maintenance?status=${status}`);

  const resolve = async (id: string) => {
    await api(`/maintenance/${id}/resolve`, "PUT", { resolution: "" });
    reload();
  };

  return (
    <View style={c.screen}>
      <Header back title="Manutenção" subtitle="Equipamentos com avaria" />
      <View style={[c.row, { padding: 16, paddingBottom: 4, gap: 8 }]}>
        {[["open", "Em manutenção"], ["done", "Concluídas"]].map(([k, l]) => (
          <Pressable key={k} testID={`maintenance-filter-${k}`} onPress={() => setStatus(k)} style={[c.chip, status === k && c.chipActive]}>
            <Text style={[c.chipText, status === k && c.chipTextActive]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {loading && !data ? <Center loading /> : (
        <FlatList
          data={data ?? []}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 24, maxWidth: 800, width: "100%", alignSelf: "center" }}
          ListEmptyComponent={<Center text={status === "open" ? "Nenhum equipamento em manutenção." : "Nenhuma manutenção concluída."} />}
          renderItem={({ item }) => (
            <View testID={`maintenance-item-${item.id}`} style={[c.card, { gap: 8, borderLeftWidth: 4, borderLeftColor: status === "open" ? colors.warning : colors.success }]}>
              <View style={c.row}>
                <CatIcon category={item.category} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={c.strong}>{item.equipment_name} <Text style={c.muted}>x{item.quantity}</Text></Text>
                  <Text style={c.muted}>{fmtDate(item.created_at)} • {item.source}{item.event_name ? ` • ${item.event_name}` : ""} • {item.reported_by}</Text>
                </View>
                <Badge text={status === "open" ? "Aberta" : "OK"} tone={status === "open" ? "warning" : "success"} />
              </View>
              <Text style={c.text}>{item.note || "Sem observação"}</Text>
              {status === "open" && canEdit && <Btn testID={`resolve-maintenance-${item.id}`} title="Marcar como consertado" icon="check-bold" variant="secondary" onPress={() => resolve(item.id)} />}
            </View>
          )}
        />
      )}
    </View>
  );
}
