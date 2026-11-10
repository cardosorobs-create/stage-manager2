import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, uploadFile } from "@/src/api";
import { useFetch, fmtDate, fmtTime, parseLocal } from "@/src/hooks";
import { Btn, CatIcon, Field, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function EventForm() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { data: members } = useFetch<any[]>("/members");
  const { data: equipment } = useFetch<any[]>("/equipment");
  const initDate = date ? date.split("-").reverse().join("/") : fmtDate(new Date().toISOString());
  const [f, setF] = useState({ name: "", client: "", venue: "", sd: initDate, st: "18:00", ed: initDate, et: "23:59", notes: "" });
  const [team, setTeam] = useState<string[]>([]);
  const [loader, setLoader] = useState<string | null>(null);
  const [items, setItems] = useState<Record<string, number>>({});
  const [rider, setRider] = useState<any>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (!id) return;
    api(`/events/${id}`).then((e) => {
      setF({ name: e.name, client: e.client, venue: e.venue, sd: fmtDate(e.start), st: fmtTime(e.start), ed: fmtDate(e.end), et: fmtTime(e.end), notes: e.notes });
      setTeam(e.team);
      setLoader(e.load_responsible);
      setItems(Object.fromEntries(e.items.map((i: any) => [i.equipment_id, i.quantity])));
      setRider(e.rider);
    });
  }, [id]);

  const filtered = useMemo(() => (equipment ?? []).filter((e) => !q || e.name.toLowerCase().includes(q.toLowerCase())), [equipment, q]);
  const qty = (eid: string, d: number, max: number) => setItems((p) => {
    const n = Math.max(0, Math.min(max, (p[eid] ?? 0) + d));
    const { [eid]: _, ...rest } = p;
    return n ? { ...rest, [eid]: n } : rest;
  });

  const pickRider = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    setBusy(true);
    try { setRider(await uploadFile({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? undefined })); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const save = async () => {
    setErr("");
    const s = parseLocal(f.sd, f.st), e = parseLocal(f.ed, f.et);
    if (!f.name.trim()) return setErr("Informe o nome do evento");
    if (!s || !e) return setErr("Datas no formato DD/MM/AAAA e horas HH:MM");
    setBusy(true);
    try {
      const body = { name: f.name, client: f.client, venue: f.venue, notes: f.notes, start: s.toISOString(), end: e.toISOString(), team, load_responsible: loader, rider,
        items: Object.entries(items).map(([equipment_id, quantity]) => ({ equipment_id, quantity })) };
      const res = await api(id ? `/events/${id}` : "/events", id ? "PUT" : "POST", body);
      router.replace(`/event/${res.id}`);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <View style={c.screen}>
      <Header back title={id ? "Editar evento" : "Novo evento"} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24, maxWidth: 800, width: "100%", alignSelf: "center" }}>
        <Field testID="event-name-input" label="Nome do evento / banda" value={f.name} onChangeText={set("name")} placeholder="Ex: Show Banda X" />
        <Field testID="event-client-input" label="Cliente" value={f.client} onChangeText={set("client")} />
        <Field testID="event-venue-input" label="Local" value={f.venue} onChangeText={set("venue")} />
        <View style={[c.row, { alignItems: "flex-start" }]}>
          <View style={{ flex: 3 }}><Field testID="event-start-date-input" label="Data início" value={f.sd} onChangeText={set("sd")} placeholder="DD/MM/AAAA" /></View>
          <View style={{ flex: 2 }}><Field testID="event-start-time-input" label="Hora" value={f.st} onChangeText={set("st")} placeholder="HH:MM" /></View>
        </View>
        <View style={[c.row, { alignItems: "flex-start" }]}>
          <View style={{ flex: 3 }}><Field testID="event-end-date-input" label="Data fim" value={f.ed} onChangeText={set("ed")} placeholder="DD/MM/AAAA" /></View>
          <View style={{ flex: 2 }}><Field testID="event-end-time-input" label="Hora" value={f.et} onChangeText={set("et")} placeholder="HH:MM" /></View>
        </View>

        <Text style={c.h2}>Equipe</Text>
        <Text style={c.muted}>Toque para escalar. Toque no capacete para definir o responsável pela carga.</Text>
        {(members ?? []).map((m) => {
          const on = team.includes(m.id);
          return (
            <View key={m.id} style={[c.card, c.row, on && { borderColor: colors.brandPrimary }]}>
              <Pressable testID={`team-toggle-${m.id}`} style={[c.row, { flex: 1 }]} onPress={() => setTeam((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))}>
                <Icon name={on ? "check-circle" : "checkbox-blank-circle-outline"} color={on ? colors.brandPrimary : colors.muted} />
                <Text style={c.strong}>{m.name}</Text>
              </Pressable>
              <Pressable testID={`load-responsible-${m.id}`} onPress={() => { setLoader(m.id); if (!on) setTeam((p) => [...p, m.id]); }} style={{ padding: 6 }}>
                <Icon name="account-hard-hat" size={24} color={loader === m.id ? colors.brandPrimary : colors.borderStrong} />
              </Pressable>
            </View>
          );
        })}

        <Text style={c.h2}>Equipamentos ({Object.keys(items).length})</Text>
        <TextInput testID="event-equipment-search" value={q} onChangeText={setQ} placeholder="Filtrar equipamentos" placeholderTextColor={colors.muted} style={{ backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderRadius: 8, padding: 12 }} />
        {filtered.map((e) => {
          const n = items[e.id] ?? 0;
          return (
            <View key={e.id} style={[c.card, c.row, n > 0 && { borderColor: colors.brandPrimary }]}>
              <CatIcon category={e.category} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={c.strong} numberOfLines={1}>{e.name}</Text>
                <Text style={c.muted}>Estoque: {e.quantity}</Text>
              </View>
              <Pressable testID={`item-minus-${e.id}`} onPress={() => qty(e.id, -1, e.quantity)} style={{ padding: 8 }}><Icon name="minus-circle-outline" size={26} color={colors.muted} /></Pressable>
              <Text testID={`item-qty-${e.id}`} style={[c.strong, { minWidth: 24, textAlign: "center" }]}>{n}</Text>
              <Pressable testID={`item-plus-${e.id}`} onPress={() => qty(e.id, 1, 9999)} style={{ padding: 8 }}><Icon name="plus-circle" size={26} color={colors.brandPrimary} /></Pressable>
            </View>
          );
        })}

        <Text style={c.h2}>Rider</Text>
        <Btn testID="attach-rider-button" title={rider ? `Anexado: ${rider.name}` : "Anexar rider (PDF/imagem)"} icon="paperclip" variant="secondary" onPress={pickRider} loading={busy} />
        <Field testID="event-form-notes-input" label="Anotações" value={f.notes} onChangeText={set("notes")} multiline />
        {!!err && <Text testID="event-form-error" style={c.error}>{err}</Text>}
        <Btn testID="save-event-button" title="Salvar evento" icon="check-bold" onPress={save} loading={busy} />
      </KeyboardAwareScrollView>
    </View>
  );
}
