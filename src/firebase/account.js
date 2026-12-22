import { getFunctions, httpsCallable } from "firebase/functions";

const fns = getFunctions();
const _deleteFamily = httpsCallable(fns, "deleteFamily");

export async function deleteFamily(familyId) {
  if (!familyId) throw new Error("familyId required");
  await _deleteFamily({ familyId });
}
