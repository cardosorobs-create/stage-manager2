import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { Btn, Field } from "@/src/ui";
import { makeStyles, useTheme } from "@/src/theme";

const HERO = "https://images.unsplash.com/photo-1713816821469-6af8114275c5?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200";
type Mode = "login" | "company" | "invite";

export default function Login() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { login, register, googleLogin } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register({ email: email.trim(), password, name: name.trim(), company_name: mode === "company" ? companyName.trim() : undefined });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tabs: { k: Mode; l: string }[] = [
    { k: "login", l: "Entrar" },
    { k: "invite", l: "1º acesso" },
    { k: "company", l: "Nova empresa" },
  ];

  return (
    <View style={s.screen}>
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        <View style={s.hero}>
          <Image source={HERO} style={{ position: "absolute", width: "100%", height: "100%" }} contentFit="cover" />
          <LinearGradient colors={["transparent", colors.surface]} style={{ position: "absolute", width: "100%", height: "100%" }} />
          <View style={[s.heroContent, { paddingTop: insets.top + 24 }]}>
            <Image testID="app-logo" source={require("../assets/images/logo.png")} style={s.logo} contentFit="contain" />
            <Text style={s.brand}>StageManager</Text>
            <Text style={s.tag}>Som • Luz • Painel LED — do galpão ao palco</Text>
          </View>
        </View>
        <View style={s.form}>
          <View style={s.seg}>
            {tabs.map((t) => (
              <Pressable key={t.k} testID={`login-mode-${t.k}`} onPress={() => setMode(t.k)} style={[s.segItem, mode === t.k && s.segActive]}>
                <Text style={[s.segText, mode === t.k && s.segTextActive]}>{t.l}</Text>
              </Pressable>
            ))}
          </View>
          {mode === "invite" && <Text style={s.hint}>Foi convidado pela sua empresa? Use o e-mail cadastrado pelo administrador e crie sua senha.</Text>}
          {mode !== "login" && <Field testID="login-name-input" label="Seu nome" value={name} onChangeText={setName} placeholder="Nome completo" />}
          {mode === "company" && <Field testID="login-company-input" label="Nome da empresa" value={companyName} onChangeText={setCompanyName} placeholder="Ex: Sonorização XYZ" />}
          <Field testID="login-email-input" label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="voce@empresa.com" />
          <Field testID="login-password-input" label="Senha" value={password} onChangeText={setPassword} secureTextEntry placeholder="Mínimo 6 caracteres" onSubmitEditing={submit} />
          {!!err && <Text testID="login-error" style={s.err}>{err}</Text>}
          <Btn testID="login-submit-button" title={mode === "login" ? "Entrar" : mode === "company" ? "Criar empresa" : "Ativar acesso"} onPress={submit} loading={busy} />
          <View style={s.orRow}><View style={s.line} /><Text style={s.hint}>ou</Text><View style={s.line} /></View>
          {/* Login com Google temporariamente desativado */}
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.surface },
  hero: { height: 280, justifyContent: "flex-end" },
  heroContent: { padding: 24, gap: 8 },
  logo: { width: 88, height: 88, borderRadius: 16 },
  brand: { color: c.onSurface, fontSize: 34, fontWeight: "900", letterSpacing: 1 },
  tag: { color: c.onSurfaceTertiary, fontSize: 14 },
  form: { paddingHorizontal: 24, gap: 16, width: "100%", maxWidth: 480, alignSelf: "center" },
  seg: { flexDirection: "row", backgroundColor: c.surfaceSecondary, borderRadius: 8, padding: 4, borderWidth: 1, borderColor: c.border },
  segItem: { flex: 1, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 6 },
  segActive: { backgroundColor: c.brandPrimary },
  segText: { color: c.onSurfaceTertiary, fontWeight: "700", fontSize: 13 },
  segTextActive: { color: c.onBrandPrimary },
  hint: { color: c.muted, fontSize: 13 },
  err: { color: c.error, fontSize: 13 },
  orRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  line: { flex: 1, height: 1, backgroundColor: c.border },
}));
