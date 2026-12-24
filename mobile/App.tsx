import type { ScanDecision } from "../lib/contracts";
import React, { useEffect, useState, useRef } from "react";
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Desk from "./Desk";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Animated, AccessibilityInfo } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as SecureStore from "expo-secure-store";
type Item = Record<string, any>;
const mobileScreens = [
  ["Accueil", "Accueil"],
  ["Pointage", "Pointage"],
  ["Admissions", "Admissions"],
  ["Membres", "Membres"],
  ["Salles", "Réservations"],
] as const;
function firstScreen(space: Item) {
  const allowed = mobileScreens.filter(([_, module]) =>
    space.permissions?.includes(module),
  );
  return (
    allowed.find(([name]) => name === "Pointage")?.[0] || allowed[0]?.[0] || ""
  );
}
const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");
const httpsOrigin = /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/i;
const localOrigin = /^http:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/i;
const configuredBase =
  configured &&
  (httpsOrigin.test(configured) || (__DEV__ && localOrigin.test(configured)))
    ? configured
    : "";

export default function App() {
  const [base, setBase] = useState<string | null>(null);
  useEffect(() => {
    SecureStore.getItemAsync("pilot.server")
      .then((saved) => {
        const stored = (saved || "").replace(/\/+$/, "");
        const usable =
          httpsOrigin.test(stored) || (__DEV__ && localOrigin.test(stored));
        setBase(configuredBase || (usable ? stored : ""));
      })
      .catch(() => setBase(configuredBase));
  }, []);
  if (base === null)
    return (
      <SafeAreaProvider>
        <SafeAreaView style={s.authRoot}>
          <View style={s.loadingBrand}>
            <View style={s.brandMark}>
              <Text style={s.brandMarkText}>CP</Text>
            </View>
            <Text style={s.brandName}>Cowork Pilot</Text>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <Reception
      base={base}
      fixedServer={!!configuredBase}
      onServerChange={setBase}
    />
  );
}
function Reception({
  base,
  fixedServer,
  onServerChange,
}: {
  base: string;
  fixedServer: boolean;
  onServerChange: (url: string) => void;
}) {
  const [token, T] = useState(""),
    [mail, M] = useState(""),
    [pass, P] = useState(""),
    [spaces, S] = useState<Item[]>([]),
    [w, W] = useState(""),
    [perm, ask, refreshPermission] = useCameraPermissions(),
    [scan, V] = useState<Partial<ScanDecision>>({}),
    [code, C] = useState(""),
    [query, Q] = useState(""),
    [items, I] = useState<Item[]>([]),
    [searched, SearchDone] = useState(false),
    [msg, E] = useState("");
  const [signup, setSignup] = useState(false);
  const [fullName, setFullName] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, show] = useState(false);
  const [busy, Busy] = useState(false);
  const [serverDraft, setServerDraft] = useState(base);
  const [serverEditor, setServerEditor] = useState(false);
  const [screen, Screen] = useState("");
  const activeSpace = spaces.find((space) => space.id === w);
  const availableScreens = mobileScreens.filter(([_, module]) =>
    activeSpace?.permissions?.includes(module),
  );
  useEffect(() => {
    if (!token || !activeSpace) return;
    if (screen === "Paramètres" && activeSpace.role === "manager") return;
    if (!availableScreens.some(([name]) => name === screen))
      Screen(firstScreen(activeSpace));
  }, [token, activeSpace, screen, availableScreens]);
  const approvalState = activeSpace?.approval_state;
  const awaitingApproval =
    approvalState === "pending" || approvalState === "rejected";
  const alpha = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (scan.status)
      AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
        if (!reduce) {
          alpha.setValue(0.4);
          Animated.timing(alpha, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }).start();
        }
      });
  }, [scan.status]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshPermission().catch(() =>
          E("Vérifiez les permissions de la caméra."),
        );
        if (token)
          api("me")
            .then((result) => S(result.spaces))
            .catch(() => E("Reconnectez-vous."));
      }
    });
    return () => subscription.remove();
  }, [refreshPermission, token]);
  const lock = useRef(false);
  async function api(op: string, data: Item = {}, t = token, workspace = w) {
    if (!base)
      throw Error(
        "Ouvrez les options de connexion pour configurer le serveur.",
      );
    const res = await fetch(base + "/api/action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + t,
      },
      body: JSON.stringify({ op, data: { ...data, w: workspace }, mobile: true }),
    });
    const r = await res.json();
    if (r.error) throw Error(r.error);
    return r;
  }
  async function saveServer() {
    const url = serverDraft.trim().replace(/\/+$/, "").toLowerCase();
    if (!(httpsOrigin.test(url) || (__DEV__ && localOrigin.test(url))))
      throw Error(
        __DEV__
          ? "Indiquez une adresse HTTPS ou une adresse locale valide."
          : "Indiquez une adresse HTTPS valide.",
      );
    await SecureStore.deleteItemAsync("pilot.session");
    await SecureStore.setItemAsync("pilot.server", url);
    onServerChange(url);
    setServerEditor(false);
    E("");
  }
  async function session(t: string) {
    const r = await api("me", {}, t);
    if (!r.spaces.length)
      throw Error("Administration disponible sur le site web.");
    S(r.spaces);
    T(t);
    W(r.spaces[0]?.id || "");
    Screen(firstScreen(r.spaces[0] || {}));
    await SecureStore.setItemAsync(
      "pilot.session",
      JSON.stringify({ base, t }),
    );
  }
  useEffect(() => {
    SecureStore.getItemAsync("pilot.session")
      .then(async (t) => {
        if (t) {
          const saved = JSON.parse(t);
          if (saved.base === base) await session(saved.t);
        }
      })
      .catch(() => E("Reconnectez-vous."));
  }, []);
  function btn(label: string, f: () => any) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        style={({ pressed }) => [s.button, { opacity: pressed ? 0.75 : 1 }]}
        onPress={() =>
          Promise.resolve()
            .then(f)
            .catch((x) => E(x.message))
        }
      >
        <Text style={{ color: "white" }}>{label}</Text>
      </Pressable>
    );
  }
  async function read(value: string, device = "mobile") {
    if (lock.current) return;
    const code = value.trim();
    if (!code) {
      E(
        "Aucun QR actif pour ce membre. Demandez au gérant de créer ou réémettre sa carte.",
      );
      return;
    }
    lock.current = true;
    C(code);
    try {
      let result = await api("scan", { code, device });
      let matchedSpace = w;
      if (result.status === "Carte introuvable") {
        for (const space of spaces) {
          if (
            space.id === w ||
            !space.permissions?.includes("Pointage")
          )
            continue;
          try {
            const candidate = await api(
              "scan",
              { code, device },
              token,
              space.id,
            );
            if (
              candidate.status !== "Carte introuvable" &&
              candidate.status !== "Mode de pointage désactivé"
            ) {
              result = candidate;
              matchedSpace = space.id;
              break;
            }
          } catch {}
        }
      }
      if (matchedSpace !== w) {
        W(matchedSpace);
        const matched = spaces.find((space) => space.id === matchedSpace);
        if (matched) Screen(firstScreen(matched));
      }
      V({ ...result, device });
      E(
        result.status === "Carte introuvable"
          ? "QR lu, mais carte non trouvée dans vos espaces accessibles. Vérifiez l’espace d’origine de la carte."
          : "",
      );
    } catch (e) {
      E(String(e));
      lock.current = false;
    }
  }
  function reset() {
    lock.current = false;
    V({});
    C("");
    I([]);
    SearchDone(false);
    E("");
  }
  async function authenticate() {
    E("");
    if (!base) {
      E(
        "L’adresse du serveur manque. Ouvrez les options de connexion une seule fois.",
      );
      setServerEditor(true);
      return;
    }
    if (
      signup &&
      (!fullName.trim() ||
        !spaceName.trim() ||
        !city.trim() ||
        !phone.trim() ||
        pass.length < 10 ||
        confirmation !== pass)
    ) {
      E(
        "Renseignez vos coordonnées et deux mots de passe identiques de 10 caractères minimum.",
      );
      return;
    }
    Busy(true);
    try {
      const result = await api(signup ? "signup" : "login", {
        email: mail.trim(),
        password: pass,
        fullName,
        spaceName,
        city,
        phone,
      });
      if (result.applicationStatus) {
        E(
          result.applicationStatus === "approved"
            ? "Votre coworking est approuvé. Vous pouvez vous connecter."
            : result.applicationStatus === "rejected"
              ? "Votre demande a été refusée. Contactez l’administration."
              : "Votre demande est en attente. Connectez-vous après sa validation.",
        );
        P("");
        setConfirmation("");
        setSignup(false);
        return;
      }
      if (result.verify) {
        E("Confirmez votre adresse par e-mail puis connectez-vous.");
        setSignup(false);
        return;
      }
      await session(result.token);
      P("");
      setConfirmation("");
      show(false);
    } catch (error) {
      E((error as Error).message || "Connexion impossible. Réessayez.");
    } finally {
      Busy(false);
    }
  }
  async function recover() {
    E("");
    if (!base) {
      E("Configurez l’adresse du serveur dans les options de connexion.");
      setServerEditor(true);
      return;
    }
    try {
      E((await api("recover", { email: mail })).message);
    } catch (error) {
      E((error as Error).message || "Envoi impossible. Réessayez.");
    }
  }
  async function logout() {
    try {
      await api("logout");
    } finally {
      await SecureStore.deleteItemAsync("pilot.session");
      T("");
      reset();
    }
  }
  async function searchMembers() {
    I([]);
    SearchDone(false);
    if (!query.trim()) {
      E("Saisissez un nom ou un numéro de téléphone.");
      return;
    }
    try {
      const result = await api("state");
      const normalized = query.toLowerCase().replace(/\s/g, "");
      I(
        result.members
          .filter((member: Item) =>
            (member.first_name + member.last_name + member.phone)
              .toLowerCase()
              .replace(/\s/g, "")
              .includes(normalized),
          )
          .map((member: Item) => ({
            ...member,
            code: result.cards.find(
              (card: Item) => card.member_id === member.id,
            )?.digest,
          })),
      );
      SearchDone(true);
      E("");
    } catch (error) {
      E((error as Error).message || "Recherche impossible. Réessayez.");
    }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={token ? s.page : s.authPage}
          showsVerticalScrollIndicator={false}
        >
          {!token ? (
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={s.authKeyboard}
            >
              <View style={s.authBrand}>
                <View style={s.brandMark}>
                  <Text style={s.brandMarkText}>CP</Text>
                </View>
                <Text style={s.brandName}>Cowork Pilot</Text>
                <Text style={s.brandSubtitle}>La réception, simplement.</Text>
              </View>
              <View style={s.loginCard}>
                <View style={s.loginIntro}>
                  <Text style={s.loginTitle}>
                    {signup ? "Créer un espace" : "Connexion"}
                  </Text>
                  <Text style={s.loginHint}>
                    {signup
                      ? "Renseignez vos coordonnées pour demander l’ouverture du coworking."
                      : "Connectez-vous avec l’e-mail et le mot de passe de votre équipe."}
                  </Text>
                </View>
                {signup && (
                  <>
                    <View style={s.inputGroup}>
                      <Text style={s.inputLabel}>Nom complet</Text>
                      <TextInput
                        style={s.authField}
                        placeholder="Ex. Nabil Bendami"
                        autoComplete="name"
                        value={fullName}
                        onChangeText={setFullName}
                      />
                    </View>
                    <View style={s.inputGroup}>
                      <Text style={s.inputLabel}>Nom du coworking</Text>
                      <TextInput
                        style={s.authField}
                        placeholder="Ex. Espace Atlas"
                        value={spaceName}
                        onChangeText={setSpaceName}
                      />
                    </View>
                    <View style={s.inputGroup}>
                      <Text style={s.inputLabel}>Ville</Text>
                      <TextInput
                        style={s.authField}
                        placeholder="Casablanca"
                        value={city}
                        onChangeText={setCity}
                      />
                    </View>
                    <View style={s.inputGroup}>
                      <Text style={s.inputLabel}>Téléphone</Text>
                      <TextInput
                        style={s.authField}
                        placeholder="06 00 00 00 00"
                        keyboardType="phone-pad"
                        value={phone}
                        onChangeText={setPhone}
                      />
                    </View>
                  </>
                )}
                <View style={s.inputGroup}>
                  <Text style={s.inputLabel}>E-mail</Text>
                  <TextInput
                    keyboardType="email-address"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="nom@exemple.com"
                    style={s.authField}
                    value={mail}
                    onChangeText={M}
                    editable={!busy}
                    returnKeyType="next"
                  />
                </View>
                <View style={s.inputGroup}>
                  <View style={s.fieldHeading}>
                    <Text style={s.inputLabel}>Mot de passe</Text>
                    {!signup && (
                      <Pressable onPress={recover} accessibilityRole="button">
                        <Text style={s.textLink}>Oublié ?</Text>
                      </Pressable>
                    )}
                  </View>
                  <View style={s.passwordField}>
                    <TextInput
                      placeholder="Votre mot de passe"
                      style={s.passwordInput}
                      secureTextEntry={!visible}
                      value={pass}
                      onChangeText={P}
                      editable={!busy}
                      autoComplete={
                        signup ? "new-password" : "current-password"
                      }
                      returnKeyType="go"
                      onSubmitEditing={authenticate}
                    />
                    <Pressable
                      onPress={() => show(!visible)}
                      accessibilityRole="button"
                    >
                      <Text style={s.textLink}>
                        {visible ? "Masquer" : "Afficher"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
                {signup && (
                  <View style={s.inputGroup}>
                    <Text style={s.inputLabel}>Confirmer le mot de passe</Text>
                    <TextInput
                      style={s.authField}
                      secureTextEntry={!visible}
                      placeholder="Retapez le mot de passe"
                      value={confirmation}
                      onChangeText={setConfirmation}
                      editable={!busy}
                      returnKeyType="go"
                      onSubmitEditing={authenticate}
                    />
                    <Text style={s.helperText}>10 caractères minimum.</Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  style={({ pressed }) => [
                    s.loginButton,
                    pressed && s.pressed,
                    busy && s.disabled,
                  ]}
                  onPress={authenticate}
                >
                  <Text style={s.loginButtonText}>
                    {busy
                      ? "Connexion…"
                      : signup
                        ? "Créer mon espace"
                        : "Se connecter"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSignup(!signup);
                    setConfirmation("");
                    E("");
                  }}
                >
                  <Text style={s.switchMode}>
                    {signup
                      ? "Déjà inscrit ? Se connecter"
                      : "Créer un compte coworking"}
                  </Text>
                </Pressable>
                <Text style={s.loginFootnote}>
                  Accès équipe · Les droits sont définis par le gérant.
                </Text>
              </View>
              {!fixedServer && (
                <View style={s.serverTools}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setServerEditor(!serverEditor)}
                  >
                    <Text style={s.serverToggle}>Options de connexion</Text>
                  </Pressable>
                  {serverEditor && (
                    <View style={s.serverCard}>
                      <Text style={s.inputLabel}>Adresse du serveur</Text>
                      <TextInput
                        style={s.authField}
                        value={serverDraft}
                        onChangeText={setServerDraft}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        placeholder="https://votre-espace.com"
                      />
                      <Pressable
                        accessibilityRole="button"
                        style={s.serverSave}
                        onPress={() =>
                          saveServer().catch((error) => E(error.message))
                        }
                      >
                        <Text style={s.serverSaveText}>
                          Enregistrer l’adresse
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
            </KeyboardAvoidingView>
          ) : (
            <>
              <View style={s.appHeader}>
                <View style={s.headerBrand}>
                  <View style={s.headerMark}>
                    <Text style={s.headerMarkText}>CP</Text>
                  </View>
                  <View style={s.headerCopy}>
                    <Text style={s.headerName}>Cowork Pilot</Text>
                    <Text numberOfLines={1} style={s.headerSpace}>
                      {activeSpace?.name || "Réception mobile"}
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={s.logoutChip}
                  onPress={() => logout().catch((error) => E(error.message))}
                >
                  <Text style={s.logoutText}>Sortir</Text>
                </Pressable>
              </View>
              {spaces.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.workspaceList}
                >
                  {spaces.map((space) => (
                    <Pressable
                      key={space.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: w === space.id }}
                      style={[
                        s.workspaceChip,
                        w === space.id && s.workspaceChipActive,
                      ]}
                      onPress={() => {
                        reset();
                        W(space.id);
                        Screen(firstScreen(space));
                      }}
                    >
                      <Text
                        style={[
                          s.workspaceText,
                          w === space.id && s.workspaceTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {space.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              {awaitingApproval ? (
                <View style={s.approvalCard}>
                  <Text style={s.sectionTitle}>
                    {approvalState === "pending"
                      ? "Demande en attente"
                      : "Demande refusée"}
                  </Text>
                  <Text style={s.bodyText}>
                    {approvalState === "pending"
                      ? "Votre coworking sera accessible dès la validation."
                      : "Contactez l’administration pour faire réexaminer la demande."}
                  </Text>
                  {btn("Actualiser le statut", async () => {
                    const result = await api("me");
                    S(result.spaces);
                  })}
                </View>
              ) : !screen ? (
                <Text style={s.feedback}>
                  Aucun écran mobile n’est autorisé pour ce compte. Ouvrez le
                  site pour consulter les autres modules autorisés.
                </Text>
              ) : screen === "Pointage" ? (
                <View style={s.moduleCard}>
                  <View style={s.moduleHeading}>
                    <Text style={s.sectionTitle}>Pointage</Text>
                    <Text style={s.bodyText}>
                      Scannez la carte membre ou retrouvez la personne.
                    </Text>
                  </View>
                  {perm?.granted ? (
                    !scan.status && (
                      <CameraView
                        style={s.camera}
                        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                        onBarcodeScanned={(e) => read(e.data)}
                      />
                    )
                  ) : perm?.canAskAgain === false ? (
                    <>
                      <Text style={s.bodyText}>
                        La caméra est désactivée. Activez-la dans les réglages
                        ou recherchez un membre ci-dessous.
                      </Text>
                      {btn("Ouvrir les réglages", () => Linking.openSettings())}
                    </>
                  ) : (
                    btn("Autoriser la caméra", ask)
                  )}
                  <View style={s.inputGroup}>
                    <Text style={s.inputLabel}>Nom ou téléphone</Text>
                    <TextInput
                      style={s.field}
                      value={query}
                      onChangeText={(value) => {
                        Q(value);
                        I([]);
                        SearchDone(false);
                      }}
                      placeholder="Ex. Sara ou 06 12 34…"
                      returnKeyType="search"
                      onSubmitEditing={() => void searchMembers()}
                    />
                  </View>
                  {btn("Rechercher un membre", searchMembers)}
                  {searched && items.length === 0 && (
                    <Text style={s.helperText}>
                      Aucun membre ne correspond à cette recherche.
                    </Text>
                  )}
                  {items.map((x) =>
                    x.code ? (
                      btn(x.first_name + " " + x.last_name, () => {
                        reset();
                        return read(x.code, "manual");
                      })
                    ) : (
                      <Text key={x.id} style={s.status}>
                        {x.first_name} {x.last_name} · aucune carte QR active
                      </Text>
                    ),
                  )}
                  <Animated.Text
                    accessibilityLiveRegion="polite"
                    style={[s.scanStatus, { opacity: alpha }]}
                  >
                    {scan.status}
                  </Animated.Text>
                  {(scan.name || scan.remaining != null) && (
                    <Text style={s.bodyText}>
                      {scan.name}{" "}
                      {scan.remaining != null
                        ? scan.remaining + " jours restants"
                        : ""}
                    </Text>
                  )}
                  {(scan.allowed || scan.open) &&
                    btn(
                      scan.open ? "Confirmer la sortie" : "Confirmer l’entrée",
                      async () =>
                        V(
                          await api(scan.open ? "exit" : "enter", {
                            code,
                            device: scan.device,
                            key: scan.key,
                          }),
                        ),
                    )}
                  {btn("Nouvelle lecture", reset)}
                </View>
              ) : (
                <View style={s.moduleCard}>
                  {activeSpace?.role === "manager" && screen === "Accueil" && (
                    <Pressable
                      style={s.settingsShortcut}
                      onPress={() => Screen("Paramètres")}
                    >
                      <Text style={s.settingsShortcutText}>
                        Paramètres du coworking
                      </Text>
                    </Pressable>
                  )}
                  <Desk
                    key={w + screen}
                    screen={screen}
                    api={api}
                    space={activeSpace!}
                    rename={(name) =>
                      S(
                        spaces.map((space) =>
                          space.id === w ? { ...space, name } : space,
                        ),
                      )
                    }
                  />
                </View>
              )}
            </>
          )}
          {msg ? (
            <Text style={s.feedback} accessibilityLiveRegion="polite">
              {msg}
            </Text>
          ) : null}
        </ScrollView>
        {token && !awaitingApproval && (
          <View style={s.tabBar}>
            {availableScreens.map(([name]) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: name === screen }}
                onPress={() => {
                  Screen(name);
                  reset();
                }}
                style={[s.tabItem, name === screen && s.tabItemActive]}
              >
                <Text style={[s.tabText, name === screen && s.tabTextActive]}>
                  {name === "Admissions" ? "Admettre" : name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fff8f5" },
  page: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 22,
    gap: 16,
  },
  authRoot: { flex: 1, backgroundColor: "#fff8f5", justifyContent: "center" },
  loadingBrand: { alignItems: "center", gap: 12 },
  authPage: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 24,
    paddingHorizontal: 22,
    paddingTop: 32,
    paddingBottom: 28,
  },
  authKeyboard: { flex: 1, justifyContent: "center", gap: 24 },
  authBrand: { alignItems: "center", gap: 8 },
  brandMark: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: "#8b0000",
    alignItems: "center",
    justifyContent: "center",
    borderCurve: "continuous",
  },
  brandMarkText: {
    color: "white",
    fontWeight: "800",
    fontSize: 21,
    letterSpacing: 0.5,
  },
  brandName: {
    color: "#761010",
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  brandSubtitle: { color: "#766966", fontSize: 15 },
  loginCard: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#f0ded9",
    borderRadius: 22,
    borderCurve: "continuous",
    padding: 20,
    gap: 17,
  },
  loginIntro: { gap: 6 },
  loginTitle: { color: "#231918", fontSize: 25, fontWeight: "700" },
  loginHint: { color: "#766966", fontSize: 14, lineHeight: 20 },
  inputGroup: { gap: 8 },
  inputLabel: { color: "#382c2a", fontSize: 13, fontWeight: "600" },
  fieldHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  textLink: { color: "#8b0000", fontSize: 13, fontWeight: "700" },
  authField: {
    minHeight: 52,
    backgroundColor: "#fffdfc",
    paddingHorizontal: 14,
    borderRadius: 13,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "#e5d8d4",
    color: "#241d1b",
    fontSize: 15,
  },
  passwordField: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fffdfc",
    paddingHorizontal: 14,
    borderRadius: 13,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "#e5d8d4",
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 13,
    color: "#241d1b",
    fontSize: 15,
  },
  helperText: { color: "#867975", fontSize: 12 },
  loginButton: {
    minHeight: 54,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "#8b0000",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  loginButtonText: { color: "white", fontWeight: "700", fontSize: 16 },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.58 },
  switchMode: {
    color: "#8b0000",
    textAlign: "center",
    fontWeight: "700",
    paddingVertical: 2,
  },
  loginFootnote: {
    color: "#8b807d",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
  },
  serverTools: { alignItems: "center", gap: 10 },
  serverToggle: {
    color: "#8b0000",
    fontSize: 13,
    fontWeight: "600",
    padding: 8,
  },
  serverCard: {
    width: "100%",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#f0ded9",
    borderRadius: 18,
    borderCurve: "continuous",
    padding: 16,
    gap: 12,
  },
  serverSave: {
    minHeight: 46,
    backgroundColor: "#fbedeb",
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  serverSaveText: { color: "#8b0000", fontWeight: "700" },
  appHeader: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerMark: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "#8b0000",
    alignItems: "center",
    justifyContent: "center",
  },
  headerMarkText: { color: "white", fontSize: 13, fontWeight: "800" },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  headerName: { color: "#761010", fontSize: 16, fontWeight: "800" },
  headerSpace: { color: "#766966", fontSize: 12 },
  logoutChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "#edd8d2",
    backgroundColor: "white",
  },
  logoutText: { color: "#8b0000", fontSize: 12, fontWeight: "700" },
  workspaceList: { flexDirection: "row", gap: 8, paddingVertical: 3 },
  workspaceChip: {
    maxWidth: 220,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderCurve: "continuous",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#eadbd6",
  },
  workspaceChipActive: { backgroundColor: "#8b0000", borderColor: "#8b0000" },
  workspaceText: { color: "#5e514e", fontSize: 12, fontWeight: "600" },
  workspaceTextActive: { color: "white" },
  approvalCard: {
    backgroundColor: "white",
    borderColor: "#f0ded9",
    borderWidth: 1,
    borderRadius: 18,
    borderCurve: "continuous",
    padding: 18,
    gap: 12,
  },
  moduleCard: {
    backgroundColor: "white",
    borderColor: "#f0ded9",
    borderWidth: 1,
    borderRadius: 20,
    borderCurve: "continuous",
    padding: 16,
    gap: 16,
  },
  moduleHeading: { gap: 5 },
  sectionTitle: { color: "#251b19", fontSize: 22, fontWeight: "700" },
  bodyText: { color: "#766966", fontSize: 14, lineHeight: 20 },
  camera: { height: 230, borderRadius: 16, overflow: "hidden" },
  scanStatus: {
    color: "#8b0000",
    fontSize: 23,
    fontWeight: "700",
    textAlign: "center",
    minHeight: 30,
  },
  feedback: {
    backgroundColor: "#fff0ed",
    borderColor: "#f2d4cd",
    borderWidth: 1,
    borderRadius: 13,
    borderCurve: "continuous",
    padding: 13,
    color: "#6e221a",
    lineHeight: 19,
  },
  settingsShortcut: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fbedeb",
    borderRadius: 12,
    borderCurve: "continuous",
  },
  settingsShortcutText: { color: "#8b0000", fontWeight: "700", fontSize: 13 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "white",
    borderTopWidth: 1,
    borderColor: "#f0ded9",
    paddingHorizontal: 5,
    paddingTop: 7,
    paddingBottom: 6,
    gap: 3,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  tabItemActive: { backgroundColor: "#fbedeb" },
  tabText: {
    color: "#766966",
    fontWeight: "600",
    fontSize: 10,
    textAlign: "center",
  },
  tabTextActive: { color: "#8b0000", fontWeight: "800" },
  title: { color: "#8b0000", fontSize: 26, fontWeight: "700" },
  button: {
    minHeight: 50,
    paddingHorizontal: 16,
    backgroundColor: "#8b0000",
    borderRadius: 13,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  status: {
    backgroundColor: "#fff0ed",
    borderRadius: 12,
    borderCurve: "continuous",
    padding: 13,
    color: "#6e221a",
    lineHeight: 19,
  },
  field: {
    minHeight: 52,
    backgroundColor: "#fffdfc",
    paddingHorizontal: 14,
    borderRadius: 13,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: "#e5d8d4",
    color: "#241d1b",
    fontSize: 15,
  },
});
