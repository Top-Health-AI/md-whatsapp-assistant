// One file per business in this folder, named with the business's full name.
// To add a business: create its file, then add one import line and its name in the list below.
import painManagementCenterOfMeridian from './pain-management-center-of-meridian.js';
import laboratoireCasalabPalmier from './laboratoire-casalab-palmier.js';
import nestMaroc from './nest-maroc.js';

const all = [painManagementCenterOfMeridian, laboratoireCasalabPalmier, nestMaroc];

export const PRACTICES = Object.fromEntries(all.filter(p => p.id).map(p => [p.id, p.prompt]));
