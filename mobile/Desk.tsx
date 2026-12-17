import React, { useState, useEffect, useRef } from "react";
import {
  Text,
  TextInput,
  View,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
} from "react-native";
type RecordData = Record<string, any>;
type Props = {
  api: (op: string, data?: RecordData) => Promise<any>;
  screen: string;
  space: RecordData;
  rename: (name: string) => void;
};
export default function Desk({ api, screen, space, rename }: Props) {
  const [data, D] = useState<RecordData>(),
    [message, M] = useState(""),
    [busy, B] = useState(false),
    [values, F] = useState<RecordData>({}),
    [selected, S] = useState(""),
    [matches, H] = useState<RecordData[]>([]),
    [requestId, A] = useState("");
  const lock = useRef(false);
  async function load() {
    D(await api("state"));
  }
  useEffect(() => {
    let live = true;
    api("state")
      .then((r) => {
        if (live) D(r);
      })
      .catch((e) => {
        if (live) M(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  async function run(f: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    B(true);
    M("");
    try {
      await f();
      await load();
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
      lock.current = false;
    }
  }
  const button = (label: string, f: () => Promise<void>) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      style={s.action}
      onPress={() => run(f)}
    >
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
  const field = (key: string, label: string) => (
    <View>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={s.field}
        value={values[key] || ""}
        onChangeText={(v) => F({ ...values, [key]: v })}
        keyboardType={
          key === "phone"
            ? "phone-pad"
            : key === "paid"
              ? "decimal-pad"
              : "default"
        }
      />
    </View>
  );
  async function confirm(id: string, extra: RecordData = {}) {
    const r = await api("confirm", { id, ...extra });
    if (r.matches) {
      H(r.matches);
      A(id);
    } else {
      H([]);
      A("");
      F({});
      M("Admission confirmée. La carte du membre est disponible.");
      S(r.id);
    }
  }
  const member = data?.members?.find((m: RecordData) => m.id === selected);
  return (
    <View style={s.stack}>
      <Text style={s.title}>{screen}</Text>
      {message && (
        <Text accessibilityLiveRegion="polite" style={s.status}>
          {message}
        </Text>
      )}
      {!data ? (
        <ActivityIndicator />
      ) : screen === "Accueil" ? (
        <View style={s.panel}>
          <Text style={s.strong}>{space.name}</Text>
          <Text>
            {data.visits.filter((v: RecordData) => !v.exited).length} personnes
            présentes
          </Text>
          <Text>
            {
              data.admissions.filter((a: RecordData) => a.state === "pending")
                .length
            }{" "}
            admissions en attente
          </Text>
          <Text>{data.members.length} membres inscrits</Text>
          <Text>
            {
              data.bookings.filter(
                (b: RecordData) =>
                  b.state === "confirmed" && Date.parse(b.starts) > Date.now(),
              ).length
            }{" "}
            réservations à venir
          </Text>
        </View>
      ) : screen === "Paramètres" && space.role === "manager" ? (
        <View style={s.panel}>
          <Text>
            {space.name} · {data.settings[0].config.mode}
          </Text>
          {field("name", "Nouveau nom du coworking")}
          {field("hours", "Horaires d’ouverture")}
          {button("Enregistrer", async () => {
            const name = values.name?.trim() || space.name;
            await api("settings", {
              ...data.settings[0].config,
              name,
              logo: space.logo,
              hours: values.hours || data.settings[0].config.hours,
            });
            rename(name);
            M("Paramètres enregistrés.");
          })}
        </View>
      ) : screen === "Salles" ? (
        <>
          {data.rooms.length === 0 && (
            <Text>
              Aucune salle configurée. Ajoutez une salle depuis les paramètres
              web.
            </Text>
          )}
          {data.rooms.map((room: RecordData) => (
            <View key={room.id} style={s.panel}>
              {button(
                (selected === room.id ? "✓ " : "") +
                  room.label +
                  " · " +
                  room.capacity +
                  " places",
                async () => S(room.id),
              )}
              {data.bookings
                .filter(
                  (b: RecordData) =>
                    b.room_id === room.id &&
                    b.state === "confirmed" &&
                    Date.parse(b.ends) > Date.now(),
                )
                .map((b: RecordData) => (
                  <Text key={b.id}>
                    {b.contact} ·{" "}
                    {new Date(b.starts).toLocaleString("fr-FR", {
                      timeZone: "Africa/Casablanca",
                    })}
                  </Text>
                ))}
            </View>
          ))}
          {selected && (
            <>
              {field("contact", "Client")}
              {field("phone", "Téléphone")}
              {field("participants", "Participants")}
              {field("day", "Date · AAAA-MM-JJ")}
              {field("start", "Début · HH:MM")}
              {field("end", "Fin · HH:MM")}
              {field("paid", "Acompte en DH")}
              {button("Réserver", async () => {
                await api("book", {
                  ...values,
                  room: selected,
                  local: true,
                  start: values.day + "T" + values.start,
                  end: values.day + "T" + values.end,
                  paid: values.paid || 0,
                  participants: values.participants || 1,
                });
                F({});
                S("");
                M("Réservation confirmée.");
              })}
            </>
          )}
        </>
      ) : screen === "Admissions" ? (
        <>
          {field("first", "Prénom")}
          {field("last", "Nom")}
          {field("phone", "Numéro WhatsApp")}
          {button("Enregistrer l’admission", async () => {
            const a = await api("admit", values);
            await confirm(a.id);
          })}
          {matches.length > 0 && (
            <View>
              <Text>Ce numéro figure déjà dans le dossier de :</Text>
              {matches.map((m) => (
                <View key={m.id}>
                  {button(m.first_name + " " + m.last_name, () =>
                    confirm(requestId, { member: m.id }),
                  )}
                </View>
              ))}
              {button("Créer une fiche distincte", () =>
                confirm(requestId, { separate: true }),
              )}
            </View>
          )}
          <Text style={s.title}>Demandes en attente</Text>
          {!data.admissions.some((a: RecordData) => a.state === "pending") && (
            <Text>Aucune demande à vérifier.</Text>
          )}
          {data.admissions
            .filter((a: RecordData) => a.state === "pending")
            .map((a: RecordData) => (
              <View key={a.id} style={s.panel}>
                <Text>
                  {a.first_name} {a.last_name} · {a.phone}
                </Text>
                {button("Confirmer cette demande", () => confirm(a.id))}
              </View>
            ))}
        </>
      ) : (
        <>
          {field("search", "Rechercher un membre")}
          {data.members
            .filter((m: RecordData) =>
              (m.first_name + " " + m.last_name + m.phone)
                .toLowerCase()
                .includes((values.search || "").toLowerCase()),
            )
            .map((m: RecordData) => (
              <Pressable
                accessibilityRole="button"
                style={s.panel}
                key={m.id}
                onPress={() => S(m.id)}
              >
                <Text style={s.strong}>
                  {m.first_name} {m.last_name}
                </Text>
                <Text>{m.phone}</Text>
              </Pressable>
            ))}
          {!data.members.length && (
            <Text>Inscrivez votre premier membre dans Admissions.</Text>
          )}
          {member && (
            <View style={s.panel}>
              <Text style={s.title}>
                {member.first_name} {member.last_name}
              </Text>
              <Text>{member.phone}</Text>
              {data.passes
                .filter((x: RecordData) => x.member_id === member.id)
                .map((p: RecordData) => (
                  <Text key={p.id}>
                    {
                      data.plans.find((v: RecordData) => v.id === p.plan_id)
                        ?.label
                    }{" "}
                    ·{" "}
                    {p.granted_days != null
                      ? p.granted_days -
                        data.daily_uses.filter(
                          (v: RecordData) => v.pass_id === p.id,
                        ).length +
                        " jours restants"
                      : "Fin " + new Date(p.ends).toLocaleDateString("fr-FR")}
                  </Text>
                ))}
              {data.sales
                .filter((v: RecordData) => v.member_id === member.id)
                .map((sale: RecordData) => {
                  let lines = data.lines.filter(
                    (l: RecordData) => l.sale_id === sale.id,
                  );
                  let due =
                    lines.reduce(
                      (v: number, l: RecordData) => v + l.qty * l.unit_price,
                      0,
                    ) -
                    data.payments
                      .filter((l: RecordData) => l.sale_id === sale.id)
                      .reduce(
                        (v: number, l: RecordData) => v + Number(l.amount),
                        0,
                      ) -
                    data.credits
                      .filter((c: RecordData) =>
                        lines.some((l: RecordData) => l.id === c.line_id),
                      )
                      .reduce(
                        (v: number, l: RecordData) => v + Number(l.amount),
                        0,
                      );
                  return (
                    <View key={sale.id} style={s.stack}>
                      <Text>
                        {lines.map((l: RecordData) => l.label).join(", ")} ·{" "}
                        {due} DH dus
                      </Text>
                      {due > 0 && (
                        <>
                          {field("paid", "Versement en espèces (DH)")}
                          {button("Encaisser le versement", async () => {
                            await api("pay", {
                              id: sale.id,
                              paid: values.paid,
                              mode: "Espèces",
                            });
                            F({ ...values, paid: "" });
                            M("Encaissement enregistré.");
                          })}
                        </>
                      )}
                    </View>
                  );
                })}
            </View>
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  stack: { gap: 12 },
  title: { fontSize: 24, fontWeight: "600", color: "#102441" },
  strong: { fontWeight: "700", fontSize: 17 },
  field: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#c9d4e4",
    borderRadius: 8,
    padding: 12,
    minHeight: 48,
  },
  panel: {
    backgroundColor: "white",
    padding: 16,
    gap: 8,
    borderRadius: 12,
    borderColor: "#dce4f1",
    borderWidth: 1,
  },
  action: { backgroundColor: "#2056d7", padding: 14, borderRadius: 8 },
  actionText: { color: "white", fontWeight: "600" },
  status: { backgroundColor: "#e7efff", padding: 12, color: "#102441" },
});
