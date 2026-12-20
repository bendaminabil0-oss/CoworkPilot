import type { ScanDecision } from "../lib/contracts";
import React, { useEffect, useState, useRef } from "react";
import {
  AppState,
  Linking,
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
const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");
const httpsOrigin = /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/i;

export default function App() {
  const [base, setBase] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    SecureStore.getItemAsync("pilot.server")
      .then((saved) => {
        const url = configured || saved || "";
        setBase(httpsOrigin.test(url) || (__DEV__ && configured) ? url : "");
      })
      .catch(() => setBase(""));
  }, []);
  if (base === null) return null;
  if (base)
    return (
      <Reception key={base} base={base} changeServer={() => setBase("")} />
    );
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={s.page}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.title}>Cowork Pilot</Text>
          <Text>Adresse de votre espace</Text>
          <Text>
            Recopiez l’adresse HTTPS affichée dans les paramètres du site.
            Vérifiez le domaine avant de vous connecter.
          </Text>
          <TextInput
            style={s.field}
            value={address}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://…"
            onChangeText={setAddress}
          />
          <Pressable
            accessibilityRole="button"
            style={s.button}
            onPress={async () => {
              const url = address.trim().replace(/\/+$/, "").toLowerCase();
              if (!httpsOrigin.test(url))
                return setError("Indiquez uniquement le domaine avec https://");
              try {
                await SecureStore.deleteItemAsync("pilot.session");
                await SecureStore.setItemAsync("pilot.server", url);
                setBase(url);
              } catch {
                setError("Impossible d’enregistrer cette adresse.");
              }
            }}
          >
            <Text style={{ color: "white" }}>Continuer</Text>
          </Pressable>
          <Text>{error}</Text>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
function Reception({
  base,
  changeServer,
}: {
  base: string;
  changeServer: () => void;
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
    [msg, E] = useState("");
  const [signup, setSignup] = useState(false);
  const [fullName, setFullName] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, show] = useState(false);
  const [screen, Screen] = useState("Pointage");
  const activeSpace = spaces.find((space) => space.id === w);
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
      if (state === "active")
        refreshPermission().catch(() =>
          E("Vérifiez les permissions de la caméra."),
        );
    });
    return () => subscription.remove();
  }, [refreshPermission]);
  const lock = useRef(false);
  async function api(op: string, data: Item = {}, t = token) {
    const res = await fetch(base + "/api/action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + t,
      },
      body: JSON.stringify({ op, data: { ...data, w }, mobile: true }),
    });
    const r = await res.json();
    if (r.error) throw Error(r.error);
    return r;
  }
  async function session(t: string) {
    const r = await api("me", {}, t);
    if (!r.spaces.length)
      throw Error("Administration disponible sur le site web.");
    Screen("Pointage");
    S(r.spaces);
    T(t);
    W(r.spaces[0]?.id || "");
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
    lock.current = true;
    C(value);
    try {
      V({ ...(await api("scan", { code: value, device })), device });
      E("");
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
    E("");
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff9f7" }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.page}
        >
          <Text style={s.title}>Cowork Pilot</Text>
          <Text>Réception mobile</Text>
          {!token ? (
            <>
              <Text>
                Utilisez le même e-mail et le même mot de passe que sur le site.
              </Text>
              <Text selectable>{base}</Text>
              {!configured && btn("Changer d’adresse", changeServer)}
              {signup && (
                <>
                  <TextInput
                    style={s.field}
                    placeholder="Nom complet"
                    autoComplete="name"
                    onChangeText={setFullName}
                  />
                  <TextInput
                    style={s.field}
                    placeholder="Nom du coworking"
                    onChangeText={setSpaceName}
                  />
                  <TextInput
                    style={s.field}
                    placeholder="Ville"
                    onChangeText={setCity}
                  />
                  <TextInput
                    style={s.field}
                    placeholder="Téléphone"
                    keyboardType="phone-pad"
                    onChangeText={setPhone}
                  />
                  <Text>
                    Votre essai de 7 jours ou votre abonnement commence dès la
                    validation de votre demande.
                  </Text>
                </>
              )}
              <TextInput
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="E-mail"
                style={s.field}
                onChangeText={M}
              />
              <TextInput
                placeholder="Mot de passe"
                style={s.field}
                secureTextEntry={!visible}
                value={pass}
                onChangeText={P}
              />
              {signup && (
                <TextInput
                  style={s.field}
                  secureTextEntry={!visible}
                  placeholder="Confirmation du mot de passe"
                  onChangeText={setConfirmation}
                />
              )}
              {btn(
                visible
                  ? "Masquer le mot de passe"
                  : "Afficher le mot de passe",
                () => show(!visible),
              )}
              {btn(signup ? "Créer un compte" : "Se connecter", async () => {
                E("");
                if (
                  signup &&
                  (!fullName.trim() ||
                    !spaceName.trim() ||
                    !city.trim() ||
                    !phone.trim() ||
                    pass.length < 10 ||
                    confirmation !== pass)
                )
                  throw Error(
                    "Renseignez vos coordonnées et deux mots de passe identiques de 10 caractères minimum.",
                  );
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
              })}
              {btn(
                signup
                  ? "Déjà inscrit ? Se connecter"
                  : "Nouveau compte · Créer un compte",
                () => {
                  setSignup(!signup);
                  setConfirmation("");
                  setFullName("");
                  setSpaceName("");
                  setCity("");
                  setPhone("");
                  E("");
                },
              )}
              {!signup &&
                btn("Mot de passe oublié", async () =>
                  E((await api("recover", { email: mail })).message),
                )}
            </>
          ) : (
            <>
              {!awaitingApproval &&
                screen === "Accueil" &&
                activeSpace?.role === "manager" &&
                btn("Paramètres", () => Screen("Paramètres"))}
              {spaces.map((x) =>
                btn((w === x.id ? "✓ " : "") + x.name, () => {
                  reset();
                  W(x.id);
                  Screen("Pointage");
                }),
              )}
              {awaitingApproval ? (
                <>
                  <Text style={s.title}>
                    {approvalState === "pending"
                      ? "Coworking en attente de validation"
                      : "Demande de coworking refusée"}
                  </Text>
                  {btn("Actualiser le statut", async () => {
                    const result = await api("me");
                    S(result.spaces);
                  })}
                </>
              ) : screen === "Pointage" ? (
                <>
                  {perm?.granted ? (
                    !scan.status && (
                      <CameraView
                        style={{ height: 260 }}
                        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                        onBarcodeScanned={(e) => read(e.data)}
                      />
                    )
                  ) : perm?.canAskAgain === false ? (
                    <>
                      <Text>
                        La caméra est désactivée. Activez-la dans les réglages
                        ou recherchez un membre ci-dessous.
                      </Text>
                      {btn("Ouvrir les réglages", () => Linking.openSettings())}
                    </>
                  ) : (
                    btn("Autoriser la caméra", ask)
                  )}
                  <TextInput
                    style={s.field}
                    value={query}
                    onChangeText={Q}
                    placeholder="Rechercher par nom ou téléphone"
                  />
                  {btn("Rechercher", async () => {
                    const r = await api("state");
                    I(
                      r.members
                        .filter((m: Item) =>
                          (m.first_name + m.last_name + m.phone)
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                        )
                        .map((m: Item) => ({
                          ...m,
                          code: r.cards.find(
                            (c: Item) => c.member_id === m.id && !c.revoked,
                          )?.digest,
                        })),
                    );
                  })}
                  {items.map((x) =>
                    btn(x.first_name + " " + x.last_name, () => {
                      reset();
                      return read(x.code || "", "manual");
                    }),
                  )}
                  <Animated.Text
                    accessibilityLiveRegion="polite"
                    style={[s.title, { opacity: alpha }]}
                  >
                    {scan.status}
                  </Animated.Text>
                  <Text>
                    {scan.name}{" "}
                    {scan.remaining != null
                      ? scan.remaining + " jours restants"
                      : ""}
                  </Text>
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
                </>
              ) : (
                <Desk
                  key={w + screen}
                  screen={screen}
                  api={api}
                  space={activeSpace!}
                  rename={(name) =>
                    S(spaces.map((x) => (x.id === w ? { ...x, name } : x)))
                  }
                />
              )}
              {btn("Déconnexion", async () => {
                await api("logout");
                await SecureStore.deleteItemAsync("pilot.session");
                T("");
                reset();
              })}
            </>
          )}
          <Text>{msg}</Text>
        </ScrollView>
        {token && !awaitingApproval && (
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "white",
              borderTopWidth: 1,
              borderColor: "#dce4f1",
            }}
          >
            {["Accueil", "Pointage", "Admissions", "Membres", "Salles"].map(
              (name) => (
                <Pressable
                  key={name === "Admissions" ? "Admettre" : name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: name === screen }}
                  onPress={() => {
                    Screen(name);
                    reset();
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 18,
                    alignItems: "center",
                    backgroundColor: name === screen ? "#fbedeb" : "white",
                  }}
                >
                  <Text
                    style={{
                      color: "#8b0000",
                      fontWeight: "700",
                      fontSize: 12,
                      textAlign: "center",
                    }}
                  >
                    {name === "Admissions" ? "Admettre" : name}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  page: {
    padding: 24,
    paddingTop: 20,
    gap: 12,
    backgroundColor: "#fff9f7",
    flexGrow: 1,
  },
  title: { color: "#8b0000", fontSize: 26, fontWeight: "700" },
  button: { padding: 14, backgroundColor: "#8b0000", borderRadius: 9 },
  field: {
    backgroundColor: "white",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#c9d4e4",
  },
});
