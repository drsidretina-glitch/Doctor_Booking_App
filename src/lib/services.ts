/**
 * What a patient can come for, and which doctor sees it.
 * `id` is saved with the booking, so never rename one that has been used.
 * `doctorId` is the doctor's id in the Supabase `doctors` table.
 */
export const SERVICES = [
  { id: "retina", label: "Retina check-up", doctorId: 2 }, // Dr. Siddharth Pawar
  { id: "cataract_glaucoma", label: "Cataract or glaucoma check-up", doctorId: 1 }, // Dr. Uma Pawar
  { id: "general", label: "General eye check-up", doctorId: 1 }, // Dr. Uma Pawar
];

export function findService(id: unknown) {
  return SERVICES.find((service) => service.id === id);
}
