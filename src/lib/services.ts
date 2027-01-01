/**
 * What a patient can come for, and which doctor sees it.
 * `id` is saved with the booking, so never rename one that has been used.
 * `doctorId` is the doctor's id in the Supabase `doctors` table.
 * `short` describes the doctor; `hint` helps the patient choose. Each id has a drawing in src/app/ServiceArt.tsx.
 */
export const SERVICES = [
  {
    id: "retina",
    label: "Retina check-up",
    short: "Retina",
    hint: "For the back of the eye, such as diabetic eye checks",
    doctorId: 2, // Dr. Siddharth Pawar
  },
  {
    id: "cataract_glaucoma",
    label: "Cataract or glaucoma check-up",
    short: "Cataract and glaucoma",
    hint: "For cloudy vision or eye pressure",
    doctorId: 1, // Dr. Uma Pawar
  },
  {
    id: "general",
    label: "General eye check-up",
    short: "General eye care",
    hint: "For a routine check, or if you are not sure",
    doctorId: 1, // Dr. Uma Pawar
  },
];

export function findService(id: unknown) {
  return SERVICES.find((service) => service.id === id);
}
