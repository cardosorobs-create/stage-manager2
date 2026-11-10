import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { fmtTime, fmtDate } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { Header, Icon, useCommon } from "@/src/ui";
import { makeStyles, useTheme } from "@/src/theme";

export default function Chat() {
  const c = useCommon();
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const { user, company } = useAuth();
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState("");
  const listRef = useRef<FlatList>(null);

  const load = async () => {
    try { setMsgs(await api("/chat")); } catch {}
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    const m = await api("/chat", "POST", { text: t });
    setMsgs((p) => [...p, m]);
  };

  return (
    <View style={c.screen}>
      <Header title="Chat" subtitle={`Equipe ${company?.name ?? ""}`} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          testID="chat-messages-list"
          data={msgs}
          keyExtractor={(m) => m.id}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          ListEmptyComponent={<Text style={[c.muted, { textAlign: "center", marginTop: 40 }]}>Nenhuma mensagem ainda. Diga olá para a equipe!</Text>}
          renderItem={({ item }) => {
            const mine = item.user_id === user?.id;
            return (
              <View style={[s.bubble, mine ? s.mine : s.other]}>
                {!mine && <Text style={s.author}>{item.user_name}</Text>}
                <Text style={[s.text, mine && { color: colors.onBrandPrimary }]}>{item.text}</Text>
                <Text style={[s.time, mine && { color: colors.onBrandPrimary }]}>{fmtDate(item.created_at)} {fmtTime(item.created_at)}</Text>
              </View>
            );
          }}
        />
        <View style={[s.composer, { paddingBottom: bottomChrome + 8 }]}>
          <TextInput testID="chat-input" value={text} onChangeText={setText} placeholder="Mensagem" placeholderTextColor={colors.muted} style={s.input} multiline onSubmitEditing={send} />
          <Pressable testID="chat-send-button" onPress={send} style={s.send}>
            <Icon name="send" size={22} color={colors.onBrandPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bubble: { maxWidth: "80%", borderRadius: 12, padding: 10, gap: 2 },
  mine: { alignSelf: "flex-end", backgroundColor: c.brandPrimary, borderBottomRightRadius: 4 },
  other: { alignSelf: "flex-start", backgroundColor: c.surfaceTertiary, borderBottomLeftRadius: 4 },
  author: { color: c.brandSecondary, fontWeight: "800", fontSize: 12 },
  text: { color: c.onSurface, fontSize: 15 },
  time: { color: c.muted, fontSize: 10, alignSelf: "flex-end", opacity: 0.8 },
  composer: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surfaceSecondary, alignItems: "flex-end" },
  input: { flex: 1, minHeight: 44, maxHeight: 120, backgroundColor: c.surfaceTertiary, color: c.onSurface, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  send: { width: 44, height: 44, borderRadius: 8, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
}));
