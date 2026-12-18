import { useState } from "react";
import { DoorOpen, Layers } from "lucide-react";
import { Form, type Row, type Field } from "./controls";

export function Catalogue({
  plans,
  rooms,
  run,
}: {
  plans: Row[];
  rooms: Row[];
  run: (operation: string, data: Row) => Promise<unknown>;
}) {
  const [showRooms, setRooms] = useState(false);
  const [kind, setKind] = useState("jour");
  const extra: Field[] =
    kind === "carnet"
      ? [["days", "Jours de carnet", "number", 10]]
      : kind === "salle"
        ? [["hours", "Crédit horaire", "number", 1]]
        : [];
  const options = (items: Row[]) => items.map((item) => [item.id, item.label]);
  return (
    <>
      <div
        className="catalogue-switch"
        role="group"
        aria-label="Gestion du catalogue"
      >
        <button
          type="button"
          aria-controls="catalogue-plans"
          aria-pressed={!showRooms}
          onClick={() => setRooms(false)}
        >
          <Layers size={18} aria-hidden /> Formules <span>{plans.length}</span>
        </button>
        <button
          type="button"
          aria-controls="catalogue-rooms"
          aria-pressed={showRooms}
          onClick={() => setRooms(true)}
        >
          <DoorOpen size={18} aria-hidden /> Salles <span>{rooms.length}</span>
        </button>
      </div>
      <div id="catalogue-plans" className="catalogue-panel" hidden={showRooms}>
        <Form
          title="Nouvelle formule membre"
          button="Créer la formule"
          onFieldChange={(_, value) => setKind(value)}
          minimum={{ price: 0, days: 1, hours: 0.01 }}
          fields={[
            ["label", "Libellé"],
            [
              "kind",
              "Type",
              "select",
              [
                ["jour", "Journée"],
                ["carnet", "Carnet de jours"],
                ["mensuel", "Abonnement mensuel"],
                ["personnalisé", "Personnalisée"],
                ["salle", "Crédit de salle"],
              ],
            ],
            ["price", "Prix DH", "number"],
            ...extra,
          ]}
          submit={(p) => run("plan", p)}
        />
        {plans.length > 0 && (
          <Form
            title="Modifier le tarif d’une formule"
            button="Mettre à jour le prix"
            minimum={{ price: 0 }}
            fields={[
              ["id", "Formule", "select", options(plans)],
              ["price", "Nouveau prix en DH", "number"],
            ]}
            submit={(p) => run("price", p)}
          />
        )}
      </div>
      <div id="catalogue-rooms" className="catalogue-panel" hidden={!showRooms}>
        <Form
          title="Ajouter une salle"
          button="Créer la salle"
          minimum={{ capacity: 1, price: 0 }}
          fields={[
            ["label", "Salle"],
            ["capacity", "Capacité", "number"],
            ["price", "Tarif horaire DH", "number"],
          ]}
          submit={(p) => run("room", p)}
        />
        {rooms.length > 0 && (
          <Form
            title="Modifier le tarif d’une salle"
            button="Mettre à jour le tarif"
            minimum={{ price: 0 }}
            fields={[
              ["id", "Salle", "select", options(rooms)],
              ["price", "Nouveau tarif horaire en DH", "number"],
            ]}
            submit={(p) => run("price", { ...p, entity: "room" })}
          />
        )}
      </div>
    </>
  );
}
