import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useFetch, ROLE_LABEL } from "@/src/hooks";
import { Badge, Btn, ConfirmModal, Field, Header, Icon, useCommon } from "@/src/ui";
import { useTheme } from "@/src/theme";

const ROLES = ["collaborator", "manager", "admin"] as const;

export default function Team() {
  const c = useCommon();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { data, reload } = useFetch<any[]>("/members");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<string>("collaborator");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);

  const add = async () => {
    setErr(""); setBusy(true);
    try {
      await api("/members", "POST", { email: email.trim(), name: name.trim(), role });
      setEmail(""); setName("");
      reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const change = async (id: string, r: string) => {
    try { await api(`/members/${id}`, "PUT", { role: r }); reload(); } catch (e: any) { setErr(e.message); }
  };
  const remove = async () => {
    await api(`/members/${del.id}`, "DELETE");
    setDel(null); reload();
  };

  return (
    <View style={c.screen}>
      <Header back title="Equipe" subtitle={`${data?.length ?? 0} membros`} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24, maxWidth: 800, width: "100%", alignSelf: "center" }}>
        {isAdmin && (
          <View style={[c.card, { gap: 12 }]}>
            <Text style={c.strong}>Adicionar colaborador</Text>
            <Text style={c.muted}>O colaborador entra pelo app em “1º acesso” (ou Google) usando este e-mail.</Text>
            <Field testID="member-name-input" label="Nome" value={name} onChangeText={setName} />
            <Field testID="member-email-input" label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {ROLES.map((r) => (
                <Pressable key={r} testID={`member-role-${r}`} onPress={() => setRole(r)} style={[c.chip, role === r && c.chipActive]}>
                  <Text style={[c.chipText, role === r && c.chipTextActive]}>{ROLE_LABEL[r]}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {!!err && <Text testID="member-error" style={c.error}>{err}</Text>}
            <Btn testID="add-member-button" title="Adicionar" icon="plus" onPress={add} loading={busy} />
          </View>
        )}
        {(data ?? []).map((m) => (
          <View key={m.id} testID={`member-${m.id}`} style={[c.card, { gap: 8 }]}>
            <View style={c.row}>
              <Icon name={m.role === "admin" ? "shield-crown" : m.role === "manager" ? "account-tie" : "account-hard-hat"} size={26} color={colors.brandPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={c.strong}>{m.name}{m.id === user?.id ? " (você)" : ""}</Text>
                <Text style={c.muted}>{m.email}</Text>
              </View>
              {m.pending ? <Badge text="Convite pendente" tone="warning" /> : <Badge text={ROLE_LABEL[m.role]} />}
            </View>
            {isAdmin && m.id !== user?.id && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {ROLES.map((r) => (
                  <Pressable key={r} testID={`set-role-${m.id}-${r}`} onPress={() => change(m.id, r)} style={[c.chip, m.role === r && c.chipActive]}>
                    <Text style={[c.chipText, m.role === r && c.chipTextActive]}>{ROLE_LABEL[r]}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
            {isAdmin && m.id !== user?.id && (
              <Pressable testID={`remove-member-${m.id}`} onPress={() => setDel(m)} style={[c.row, { alignSelf: "flex-start", minHeight: 36 }]}>
                <Icon name="delete" size={18} color={colors.error} />
                <Text style={[c.text, { color: colors.error }]}>Remover membro</Text>
              </Pressable>
            )}
          </View>
        ))}
      </KeyboardAwareScrollView>
      <ConfirmModal visible={!!del} title="Remover membro?" message={del?.email} confirmText="Remover" onCancel={() => setDel(null)} onConfirm={remove} />
    </View>
  );
}
