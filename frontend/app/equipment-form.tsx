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

const EMPTY = { name: "", category: "audio", quantity: "1", brand: "", model: "", serial: "", location: "", notes: "", photo_path: null as string | null };

export default function EquipmentForm() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { canEdit } = useAuth();
  const [f, setF] = useState(EMPTY);
  const [detail, setDetail] = useState<any>(null);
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
      setF({ ...EMPTY, ...d, quantity: String(d.quantity) });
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
      const body = { ...f, quantity: Math.max(1, parseInt(f.quantity) || 1) };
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
