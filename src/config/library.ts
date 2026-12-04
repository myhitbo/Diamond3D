/**
 * Interrupteur de mise en ligne du configurateur à éléments (cahier du configurateur, SEC-07).
 *
 * Variable `NEXT_PUBLIC_LIBRARY_MODELS`, lue à la construction du site. À `1` : tout le chantier est servi (bagues assemblées,
 * fiches d'aperçu, planche des images, catalogue et adresse du bot). Absente : rien de ce chantier n'est visible et le site public
 * se comporte exactement comme avant. Elle vaut `1` dans les tests du chantier et sur les liens de prévisualisation ; elle reste
 * absente en production jusqu'à l'accord écrit d'Avraham (mise en ligne en trois gestes, journal des décisions du projet).
 * Fermer l'interrupteur coupe les liens de fiches déjà envoyés.
 */
export const LIBRARY_ENABLED = process.env.NEXT_PUBLIC_LIBRARY_MODELS === '1';
