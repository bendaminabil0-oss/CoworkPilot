// The original reception role keeps its modules until a manager customizes it.
export const receptionModules = [
  "Accueil", "Admissions", "Membres", "Pointage", "Réservations", "Caisse",
];
export const teamModules = [...receptionModules, "Dépenses", "Annonces"];

export function permissionsFor(role, permissions) {
  if (role === "manager") return [...teamModules, "Paramètres"];
  if (role !== "reception") return [];
  if (permissions == null) return receptionModules;
  return teamModules.filter((name) => Array.isArray(permissions) && permissions.includes(name));
}

export function validatePermissions(role, permissions) {
  if (!["manager", "reception"].includes(role)) throw Error("Rôle invalide.");
  if (role === "manager") return null;
  if (permissions === undefined) return receptionModules;
  if (!Array.isArray(permissions) || permissions.some((name) => !teamModules.includes(name)))
    throw Error("Permissions invalides.");
  return permissionsFor(role, permissions);
}
