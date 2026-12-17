import { localDay, money } from "../lib/rules.mjs";
import { date, type Row } from "./controls";

export function RoomCalendar({
  rooms,
  bookings,
  start,
  week,
}: {
  rooms: Row[];
  bookings: Row[];
  start: string;
  week: boolean;
}) {
  const noon = Date.parse((start || localDay()) + "T12:00Z");
  const days = Array.from({ length: week ? 7 : 1 }, (_, index) =>
    localDay(new Date(noon + index * 86400000)),
  );
  const label = new Intl.DateTimeFormat("fr-MA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Casablanca",
  });
  return (
    <div
      className="roomCalendar"
      tabIndex={0}
      role="region"
      aria-label="Planning par salle"
    >
      <table>
        <caption>Disponibilité des salles</caption>
        <thead>
          <tr>
            <th scope="col">Salle</th>
            {days.map((day) => (
              <th key={day} scope="col">
                {label.format(new Date(day + "T12:00Z"))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rooms.map((room, index) => (
            <tr key={room.id}>
              <th
                scope="row"
                style={{
                  borderLeft:
                    "4px solid " +
                    ["#235be7", "#008284", "#764fc0", "#ad5814"][index % 4],
                }}
              >
                {room.label}
                <small>
                  {room.capacity} places · {money(room.hourly_price)} / h
                </small>
              </th>
              {days.map((day) => {
                const slots = bookings
                  .filter(
                    (b) =>
                      b.room_id === room.id &&
                      b.state === "confirmed" &&
                      localDay(new Date(b.starts)) <= day &&
                      localDay(new Date(Date.parse(b.ends) - 1)) >= day,
                  )
                  .sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts));
                return (
                  <td key={day}>
                    {slots.length
                      ? slots.map((b) => (
                          <span className="reservedSlot" key={b.id}>
                            <b>
                              {date(b.starts).slice(-5)}–
                              {date(b.ends).slice(-5)}
                            </b>
                            {b.contact}
                          </span>
                        ))
                      : "Libre"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {!rooms.length && (
        <p>Ajoutez une salle dans les paramètres pour ouvrir le planning.</p>
      )}
    </div>
  );
}
