import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, fileUrl, uploadFile } from "@/src/api";
import { useAuth } from "@/src/auth";
import { CATEGORIES } from "@/src/categories";
import { fmtDate } from "@/src/hooks";
import { Badge, Btn, CatIcon, ConfirmModal, Field, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

const EMPTY = { is_case: false, case_items: [] as { equipment_id: string; quantity: number }[], name: "", category: "audio", quantity: "1", brand: "", model: "", serial: "", location: "", notes: "", photo_path: null as string | null };

export default function EquipmentForm() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { canEdit } = useAuth();
  const [f, setF] = useState(EMPTY);
  const [detail, setDetail] = useState<any>(null);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [showCasePicker, setShowCasePicker] = useState(false);
  useEffect(() => { api<any[]>("/equipment").then(setCatalog).catch(() => {}); }, []);
  const updateCaseItem = (equipment_id: string, quantity: number) => setF((prev) => ({ ...prev, case_items: quantity <= 0 ? prev.case_items.filter((x) => x.equipment_id !== equipment_id) : prev.case_items.some((x) => x.equipment_id === equipment_id) ? prev.case_items.map((x) => x.equipment_id === equipment_id ? { ...x, quantity } : x) : [...prev.case_items, { equipment_id, quantity }] }));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [maintNote, setMaintNote] = useState("");
  const set = (k: string) => (v: any) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (!id) return;
    api(`/equipment/${id}`).then((d) => {
      setDetail(d);
      setF({ ...EMPTY, ...d, is_case: Boolean(d.is_case), case_items: d.case_items ?? [], quantity: String(d.quantity) });
    });
  }, [id]);

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
    if (r.canceled) return;
    const a = r.assets[0];
    setUploading(true);
    try {
      const up = await uploadFile({ uri: a.uri, name: a.fileName ?? "foto.jpg", mimeType: a.mimeType ?? "image/jpeg" });
      set("photo_path")(up.path);
    } catch (e: any) { setErr(e.message); } finally { setUploading(false); }
  };

  const save = async () => {
    if (!f.name.trim()) return setErr("Informe o nome do equipamento");
    setBusy(true);
    try {
      const body = { ...f, case_items: f.is_case ? f.case_items : [], quantity: Math.max(1, parseInt(f.quantity) || 1) };
      await api(id ? `/equipment/${id}` : "/equipment", id ? "PUT" : "POST", body);
      router.back();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const reportMaintenance = async () => {
    await api("/maintenance", "POST", { equipment_id: id, quantity: 1, note: maintNote });
    setMaintNote("");
    setDetail(await api(`/equipment/${id}`));
  };

  const remove = async () => {
    setConfirm(false);
    await api(`/equipment/${id}`, "DELETE");
    router.back();
  };

  const ro = !canEdit;
  return (
    <View style={c.screen}>
      <Header back title={id ? f.name || "Equipamento" : "Novo equipamento"} subtitle={detail ? `${detail.quantity - detail.in_maintenance} de ${detail.quantity} disponíveis` : undefined}
        right={id && canEdit ? <Pressable testID="delete-equipment-button" onPress={() => setConfirm(true)} style={{ padding: 8 }}><Icon name="delete" color={colors.error} /></Pressable> : null} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24, maxWidth: 720, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <Pressable testID="equipment-photo-button" disabled={ro} onPress={pickPhoto} style={[c.card, c.row]}>
          {f.photo_path ? <Image source={fileUrl(f.photo_path)} style={{ width: 72, height: 72, borderRadius: 8 }} contentFit="cover" /> : <CatIcon category={f.category} size={72} />}
          <View style={{ flex: 1 }}>
            <Text style={c.strong}>{uploading ? "Enviando foto..." : "Foto do equipamento"}</Text>
            <Text style={c.muted}>{ro ? "Ícone da categoria ou foto" : "Toque para adicionar uma foto (opcional)"}</Text>
          </View>
          {!ro && <Icon name="camera" color={colors.brandPrimary} />}
        </Pressable>
        <Text style={c.muted}>CATEGORIA</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0, height: 36 }}>
          {CATEGORIES.map((k) => {
            const active = f.category === k.key;
            return (
              <Pressable key={k.key} disabled={ro} testID={`form-category-${k.key}`} onPress={() => set("category")(k.key)} style={[c.chip, active && c.chipActive]}>
                <Icon name={k.icon} size={16} color={active ? colors.onBrandPrimary : colors.onSurface} />
                <Text style={[c.chipText, active && c.chipTextActive]}>{k.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable testID="equipment-is-case-toggle" disabled={ro} onPress={() => setF((prev) => ({ ...prev, is_case: !prev.is_case, case_items: !prev.is_case ? prev.case_items : [] }))} style={[c.card, c.row, { justifyContent: "space-between" }]}>
          <View style={{ flex: 1 }}><Text style={c.strong}>Este equipamento é um case</Text><Text style={c.muted}>Organize equipamentos dentro de um case</Text></View>
          <Text style={c.strong}>{f.is_case ? "☑ Sim" : "☐ Não"}</Text>
        </Pressable>
        {f.is_case && (
          <View style={[c.card, { gap: 10 }]}>
            <Text style={c.h2}>Equipamentos dentro do case</Text>
            <Text style={c.muted}>A quantidade indicada é por case. O estoque disponível será validado ao salvar.</Text>
            {f.case_items.map((item) => {
              const eq = catalog.find((e) => e.id === item.equipment_id);
              return (
                <View key={item.equipment_id} style={[c.row, { justifyContent: "space-between", gap: 8 }]}>
                  <Text style={[c.text, { flex: 1 }]} numberOfLines={2}>{eq?.name ?? "Equipamento não encontrado"}</Text>
                  {!ro && <Pressable onPress={() => updateCaseItem(item.equipment_id, item.quantity - 1)} style={{ padding: 8 }}><Text style={c.strong}>−</Text></Pressable>}
                  <Text style={c.strong}>{item.quantity}</Text>
                  {!ro && <Pressable onPress={() => updateCaseItem(item.equipment_id, item.quantity + 1)} style={{ padding: 8 }}><Text style={c.strong}>+</Text></Pressable>}
                  {!ro && <Pressable onPress={() => updateCaseItem(item.equipment_id, 0)} style={{ padding: 8 }}><Text style={{ color: colors.error }}>Remover</Text></Pressable>}
                </View>
              );
            })}
            {!ro && <Btn testID="case-add-item-button" title={showCasePicker ? "Fechar lista" : "Adicionar equipamento"} icon="plus" variant="secondary" onPress={() => setShowCasePicker(!showCasePicker)} />}
            {showCasePicker && !ro && (
              <View style={{ gap: 6 }}>
                {catalog.filter((e) => !e.is_case && e.id !== id && !f.case_items.some((x) => x.equipment_id === e.id)).map((e) => (
                  <Pressable key={e.id} testID={`case-pick-${e.id}`} onPress={() => { updateCaseItem(e.id, 1); setShowCasePicker(false); }} style={[c.row, { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.surfaceTertiary }]}>
                    <Text style={[c.text, { flex: 1 }]}>{e.name}</Text><Text style={c.muted}>Estoque: {e.quantity}</Text><Icon name="plus" color={colors.brandPrimary} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
        <Field testID="equipment-name-input" editable={!ro} label="Nome" value={f.name} onChangeText={set("name")} placeholder="Ex: Caixa line array L-Acoustics K2" />
        <View style={[c.row, { alignItems: "flex-start" }]}>
          <View style={{ flex: 1 }}><Field testID="equipment-quantity-input" editable={!ro} label="Quantidade" value={f.quantity} onChangeText={set("quantity")} keyboardType="number-pad" /></View>
          <View style={{ flex: 2 }}><Field testID="equipment-location-input" editable={!ro} label="Local no galpão" value={f.location} onChangeText={set("location")} placeholder="Ex: Prateleira B3" /></View>
        </View>
        <View style={[c.row, { alignItems: "flex-start" }]}>
          <View style={{ flex: 1 }}><Field testID="equipment-brand-input" editable={!ro} label="Marca" value={f.brand} onChangeText={set("brand")} /></View>
          <View style={{ flex: 1 }}><Field testID="equipment-model-input" editable={!ro} label="Modelo" value={f.model} onChangeText={set("model")} /></View>
        </View>
        <Field testID="equipment-serial-input" editable={!ro} label="Nº de série / patrimônio" value={f.serial} onChangeText={set("serial")} />
        <Field testID="equipment-notes-input" editable={!ro} label="Anotações" value={f.notes} onChangeText={set("notes")} multiline placeholder="Observações, cuidados, acessórios..." />
        {!!err && <Text testID="equipment-form-error" style={c.error}>{err}</Text>}
        {canEdit && <Btn testID="save-equipment-button" title="Salvar equipamento" icon="check-bold" onPress={save} loading={busy} />}

        {detail && (
          <>
            <Text style={c.h2}>Próximos eventos</Text>
            {detail.events.length ? detail.events.map((e: any) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={c.card}><Text style={c.strong}>{e.name}</Text><Text style={c.muted}>{fmtDate(e.start)}</Text></Pressable>
            )) : <Text style={c.muted}>Não alocado em eventos futuros.</Text>}
            <Text style={c.h2}>Manutenção</Text>
            <Field testID="maintenance-note-input" label="Relatar avaria" value={maintNote} onChangeText={setMaintNote} placeholder="Descreva o problema" />
            <Btn testID="report-maintenance-button" title="Enviar 1 unidade para manutenção" icon="wrench" variant="secondary" onPress={reportMaintenance} />
            {detail.maintenance.map((m: any) => (
              <View key={m.id} style={[c.card, { gap: 4 }]}>
                <View style={[c.row, { justifyContent: "space-between" }]}>
                  <Text style={c.strong}>{fmtDate(m.created_at)} • {m.source}</Text>
                  <Badge text={m.status === "open" ? "Aberta" : "Concluída"} tone={m.status === "open" ? "warning" : "success"} />
                </View>
                <Text style={c.text}>{m.note || "Sem descrição"}</Text>
              </View>
            ))}
          </>
        )}
      </KeyboardAwareScrollView>
      <ConfirmModal visible={confirm} title="Excluir equipamento?" message="Esta ação não pode ser desfeita." confirmText="Excluir" onCancel={() => setConfirm(false)} onConfirm={remove} />
    </View>
  );
}
