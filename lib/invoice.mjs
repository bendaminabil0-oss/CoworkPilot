export const invoiceTemplates = {
  classic: "Classique",
  modern: "Moderne",
  elegant: "Élégant",
};

export const invoiceDefaults = {
  template: "classic",
  color: "#8b0000",
  font: "auto",
  logoSize: "medium",
  contact: "",
  footer: "Merci pour votre confiance.",
};

export function invoicePreferences({
  template,
  color,
  font = "auto",
  logoSize = "medium",
  contact = "",
  footer = "",
}) {
  if (
    typeof template !== "string" ||
    !Object.hasOwn(invoiceTemplates, template)
  )
    throw Error("Choisissez un modèle de facture.");
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))
    throw Error("Couleur de facture invalide.");
  if (
    !["auto", "helvetica", "times"].includes(font) ||
    !["small", "medium", "large"].includes(logoSize)
  )
    throw Error("Police ou taille de logo invalide.");
  if (
    typeof contact !== "string" ||
    contact.length > 150 ||
    typeof footer !== "string" ||
    footer.length > 200
  )
    throw Error("Vérifiez les coordonnées et le pied de page.");
  return {
    template,
    color: color.toLowerCase(),
    font,
    logoSize,
    contact: contact.trim(),
    footer: footer.trim(),
  };
}
