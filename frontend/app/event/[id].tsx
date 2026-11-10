import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, fileUrl } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useFetch, fmtRange, fmtDate, fmtTime } from "@/src/hooks";
import { Badge, Btn, CatIcon, Center, ConfirmModal, Field, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function EventDetail() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { canEdit, user } = useAuth();
  const { data: ev, loading } = useFetch<any>(`/events/${id}`);
  const { data: members } = useFetch<any[]>("/members");
  const [notes, setNotes] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (loading || !ev) return <View style={c.screen}><Header back title="Evento" /><Center loading /></View>;
  const name = (uid: string) => members?.find((m) => m.id === uid)?.name ?? "—";
  const cl = (t: string) => ev.checklists?.find((x: any) => x.type === t);
  const isLoader = ev.load_responsible === user?.id;

  const saveNotes = async () => {
    await api(`/events/${id}/notes`, "PUT", { notes: notes ?? ev.notes });
    setSaved(true);
  };
  const remove = async () => {
    setConfirm(false);
    await api(`/events/${id}`, "DELETE");
    router.back();
  };

  return (
    <View style={c.screen}>
      <Header back title={ev.name} subtitle={fmtRange(ev.start, ev.end)}
        right={canEdit ? (
          <View style={c.row}>
            <Pressable testID="edit-event-button" onPress={() => router.push(`/event-form?id=${id}`)} style={{ padding: 8 }}><Icon name="pencil" color={colors.brandPrimary} /></Pressable>
            <Pressable testID="delete-event-button" onPress={() => setConfirm(true)} style={{ padding: 8 }}><Icon name="delete" color={colors.error} /></Pressable>
          </View>
        ) : null} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24, maxWidth: 900, width: "100%", alignSelf: "center" }}>
        {ev.conflicts.length > 0 && (
          <View testID="event-conflicts-banner" style={[c.card, { borderColor: colors.error, gap: 6 }]}>
            <View style={c.row}><Icon name="alert-octagon" color={colors.error} /><Text style={[c.strong, { color: colors.error }]}>Conflito de equipamento</Text></View>
            {ev.conflicts.map((x: any) => (
              <Text key={x.equipment_id} style={c.text}>• {x.name}: precisa {x.needed}, disponível {x.available}{x.with.length ? ` (também em: ${x.with.join(", ")})` : ""}</Text>
            ))}
          </View>
        )}
        <View style={[c.card, { gap: 8 }]}>
          {!!ev.client && <View style={c.row}><Icon name="account-group" size={18} color={colors.muted} /><Text style={c.text}>{ev.client}</Text></View>}
          {!!ev.venue && <View style={c.row}><Icon name="map-marker" size={18} color={colors.muted} /><Text style={c.text}>{ev.venue}</Text></View>}
          <View style={c.row}><Icon name="account-hard-hat" size={18} color={colors.brandPrimary} /><Text style={c.text}>Responsável pela carga: <Text style={c.strong}>{ev.load_responsible ? name(ev.load_responsible) : "não definido"}</Text></Text></View>
        </View>

        <Text style={c.h2}>Checklist de carga</Text>
        <View style={[c.row, { flexWrap: "wrap" }]}>
          {(["out", "return"] as const).map((t) => {
            const x = cl(t);
            return (
              <Pressable key={t} testID={`open-checklist-${t}`} onPress={() => router.push(`/checklist/${id}?type=${t}`)} style={[c.card, { flex: 1, minWidth: 150, gap: 6 }]}>
                <Icon name={t === "out" ? "truck" : "home-import-outline"} size={24} color={colors.brandPrimary} />
                <Text style={c.strong}>{t === "out" ? "Saída" : "Retorno"}</Text>
                {x?.status === "done" ? <Badge text={`Concluído ${fmtDate(x.completed_at)} ${fmtTime(x.completed_at)}`} tone="success" /> : <Badge text={x ? "Em andamento" : "Pendente"} tone="warning" />}
              </Pressable>
            );
          })}
        </View>
        {isLoader && <Text style={c.muted}>Você é o responsável pela carga deste evento.</Text>}

        <Text style={c.h2}>Rider da banda</Text>
        {ev.rider ? (
          <Btn testID="open-rider-button" title={ev.rider.name ?? "Abrir rider"} icon="file-pdf-box" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(fileUrl(ev.rider.path))} />
        ) : <Text style={c.muted}>Nenhum rider anexado.</Text>}

        <Text style={c.h2}>Equipamentos ({ev.items_detail.length})</Text>
        {ev.items_detail.map((it: any) => {
          const conflict = ev.conflicts.some((x: any) => x.equipment_id === it.equipment_id);
          return (
            <Pressable key={it.equipment_id} testID={`event-item-${it.equipment_id}`} onPress={() => router.push(`/equipment-form?id=${it.equipment_id}`)} style={[c.card, c.row, conflict && { borderColor: colors.error }]}>
              <CatIcon category={it.category} size={36} />
              <Text style={[c.strong, { flex: 1 }]} numberOfLines={1}>{it.name}</Text>
              {conflict && <Badge text="Conflito" tone="error" />}
              <Text style={[c.strong, { color: colors.brandPrimary }]}>x{it.quantity}</Text>
            </Pressable>
          );
        })}

        <Text style={c.h2}>Equipe ({ev.team.length})</Text>
        <View style={[c.row, { flexWrap: "wrap", gap: 8 }]}>
          {ev.team.map((uid: string) => <Badge key={uid} text={name(uid)} tone="info" />)}
        </View>

        <Text style={c.h2}>Anotações</Text>
        <Field testID="event-notes-input" label="Notas do evento" value={notes ?? ev.notes} onChangeText={(t) => { setNotes(t); setSaved(false); }} multiline placeholder="Horário de montagem, contatos, observações..." />
        <Btn testID="save-event-notes-button" title={saved ? "Anotações salvas" : "Salvar anotações"} icon="note-text" variant="secondary" onPress={saveNotes} />
      </ScrollView>
      <ConfirmModal visible={confirm} title="Excluir evento?" message="Checklists vinculados também serão removidos." confirmText="Excluir" onCancel={() => setConfirm(false)} onConfirm={remove} />
    </View>
  );
}
