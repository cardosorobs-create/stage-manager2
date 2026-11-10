import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { Badge, Btn, CatIcon, Center, ConfirmModal, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

export default function Checklist() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, type = "out" } = useLocalSearchParams<{ id: string; type?: string }>();
  const [cl, setCl] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api(`/events/${id}/checklist/${type}`).then((d) => { setCl(d); setItems(d.items); }).catch((e) => setErr(e.message));
  }, [id, type]);

  const upd = (eid: string, patch: any) => setItems((p) => p.map((i) => (i.equipment_id === eid ? { ...i, ...patch } : i)));
  const save = async (finalize: boolean) => {
    setConfirm(false);
    setBusy(true);
    setErr("");
    try {
      const d = await api(`/events/${id}/checklist/${type}`, "PUT", { finalize, items: items.map(({ equipment_id, checked, note, damaged, damaged_qty }) => ({ equipment_id, checked, note, damaged, damaged_qty })) });
      setCl(d); setItems(d.items);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!cl) return <View style={c.screen}><Header back title="Checklist" />{err ? <Center text={err} /> : <Center loading />}</View>;
  const done = items.filter((i) => i.checked).length;
  const edit = cl.can_edit;
  const damaged = items.filter((i) => i.damaged).length;

  return (
    <View style={c.screen}>
      <Header back title={`Checklist de ${type === "out" ? "Saída" : "Retorno"}`} subtitle={cl.event.name} right={<Badge testID="checklist-progress" text={`${done}/${items.length}`} tone={done === items.length ? "success" : "brand"} />} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 140, maxWidth: 800, width: "100%", alignSelf: "center" }}>
        {cl.status === "done" && <View style={[c.card, { borderColor: colors.success }]}><Text style={[c.strong, { color: colors.success }]}>Checklist finalizado por {cl.completed_by_name}</Text></View>}
        {!edit && cl.status !== "done" && <Text style={c.muted}>Somente o responsável pela carga (ou admin/gerente) pode marcar este checklist.</Text>}
        {items.length === 0 && <Center text="Nenhum equipamento neste evento." />}
        {items.map((i) => (
          <View key={i.equipment_id} style={[c.card, { gap: 8 }, i.checked && { borderColor: colors.success }, i.damaged && { borderColor: colors.warning }]}>
            <View style={c.row}>
              <Pressable testID={`check-item-${i.equipment_id}`} disabled={!edit} onPress={() => upd(i.equipment_id, { checked: !i.checked })} style={[c.row, { flex: 1, minHeight: 44 }]}>
                <Icon name={i.checked ? "checkbox-marked" : "checkbox-blank-outline"} size={30} color={i.checked ? colors.success : colors.muted} />
                <CatIcon category={i.category} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={c.strong} numberOfLines={1}>{i.name}</Text>
                  <Text style={c.muted}>Quantidade: {i.quantity}</Text>
                </View>
              </Pressable>
              <Pressable testID={`note-toggle-${i.equipment_id}`} onPress={() => setOpen(open === i.equipment_id ? null : i.equipment_id)} style={{ padding: 8 }}>
                <Icon name={i.damaged ? "alert" : "note-text"} color={i.damaged ? colors.warning : i.note ? colors.brandPrimary : colors.muted} />
              </Pressable>
            </View>
            {open === i.equipment_id && (
              <View style={{ gap: 8 }}>
                <TextInput testID={`item-note-${i.equipment_id}`} editable={edit} value={i.note} onChangeText={(t) => upd(i.equipment_id, { note: t })} placeholder="Observação (ex: avaria, faltando cabo...)" placeholderTextColor={colors.muted} multiline style={{ backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderRadius: 8, padding: 10, minHeight: 60 }} />
                <Pressable testID={`damage-toggle-${i.equipment_id}`} disabled={!edit} onPress={() => upd(i.equipment_id, { damaged: !i.damaged })} style={c.row}>
                  <Icon name={i.damaged ? "checkbox-marked" : "checkbox-blank-outline"} color={i.damaged ? colors.warning : colors.muted} />
                  <Text style={c.text}>Avaria — enviar para manutenção</Text>
                </Pressable>
                {i.damaged && (
                  <View style={c.row}>
                    <Text style={c.muted}>Unidades com avaria:</Text>
                    <Pressable testID={`damage-minus-${i.equipment_id}`} onPress={() => upd(i.equipment_id, { damaged_qty: Math.max(1, i.damaged_qty - 1) })}><Icon name="minus-circle-outline" size={24} /></Pressable>
                    <Text style={c.strong}>{i.damaged_qty}</Text>
                    <Pressable testID={`damage-plus-${i.equipment_id}`} onPress={() => upd(i.equipment_id, { damaged_qty: Math.min(i.quantity, i.damaged_qty + 1) })}><Icon name="plus-circle" size={24} color={colors.brandPrimary} /></Pressable>
                  </View>
                )}
              </View>
            )}
          </View>
        ))}
        {!!err && <Text testID="checklist-error" style={c.error}>{err}</Text>}
      </ScrollView>
      {edit && (
        <View style={[c.row, { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: colors.surfaceSecondary, borderTopWidth: 1, borderTopColor: colors.border }]}>
          <Btn testID="checklist-save-button" title="Salvar" variant="secondary" onPress={() => save(false)} loading={busy} style={{ flex: 1 }} />
          <Btn testID="checklist-finalize-button" title={type === "out" ? "Finalizar carga" : "Finalizar retorno"} icon="check-bold" onPress={() => setConfirm(true)} style={{ flex: 2 }} />
        </View>
      )}
      <ConfirmModal visible={confirm} title="Finalizar checklist?" confirmText="Finalizar"
        message={`${done} de ${items.length} itens conferidos.${damaged ? ` ${damaged} item(ns) com avaria irão para a manutenção.` : ""}`}
        onCancel={() => setConfirm(false)} onConfirm={() => save(true)} />
    </View>
  );
}
