import type { AdminAccountStatus, AdminUser } from "../../../types/admin";
import type { UserRole } from "../../../types/User";

// Fictional accounts. Emails use a demo subdomain so they are never mistaken for real addresses.
type UserSeed = [first: string, last: string, role: UserRole, departmentId: string | null, programId: string | null, createdAt: string, status?: AdminAccountStatus];

const seeds: UserSeed[] = [
  ["Ramon", "Villaflor", "administrator", null, null, "2023-06-05T08:30:00+08:00"],
  ["Cristina", "Abellana", "administrator", null, null, "2023-06-05T09:10:00+08:00"],
  ["Noel", "Pacaña", "administrator", null, null, "2024-01-15T10:00:00+08:00"],
  ["Lourdes", "Tabanao", "administrator", null, null, "2024-08-01T13:20:00+08:00", "Inactive"],

  ["Eduardo", "Montecillo", "department_head", "dept-it", null, "2023-07-10T09:00:00+08:00"],
  ["Rosario", "Galenzoga", "department_head", "dept-eng", null, "2023-07-10T09:15:00+08:00"],
  ["Teresita", "Ybañez", "department_head", "dept-educ", null, "2023-07-11T08:40:00+08:00"],
  ["Rogelio", "Cañete", "department_head", "dept-indtech", null, "2023-07-11T10:05:00+08:00"],
  ["Marivic", "Lagunzad", "department_head", "dept-hm", null, "2023-07-12T14:30:00+08:00"],

  ["Arnel", "Dacillo", "adviser", "dept-it", null, "2023-08-01T09:00:00+08:00"],
  ["Jocelyn", "Superable", "adviser", "dept-it", null, "2023-08-01T09:30:00+08:00"],
  ["Ferdinand", "Bacalso", "adviser", "dept-eng", null, "2023-08-02T10:00:00+08:00"],
  ["Gemma", "Oledan", "adviser", "dept-eng", null, "2023-08-02T10:20:00+08:00"],
  ["Nestor", "Lumapas", "adviser", "dept-educ", null, "2023-08-03T08:45:00+08:00"],
  ["Imelda", "Cabahug", "adviser", "dept-educ", null, "2023-08-03T09:10:00+08:00"],
  ["Danilo", "Españo", "adviser", "dept-indtech", null, "2023-08-04T13:00:00+08:00"],
  ["Rowena", "Tumulak", "adviser", "dept-indtech", null, "2024-06-17T09:00:00+08:00"],
  ["Melchor", "Gerona", "adviser", "dept-hm", null, "2023-08-05T11:00:00+08:00"],
  ["Analyn", "Sumalinog", "adviser", "dept-hm", null, "2024-06-18T09:30:00+08:00", "Inactive"],

  ["Kristine Joy", "Remedio", "student", "dept-it", "prog-bsit", "2025-08-12T10:14:00+08:00"],
  ["John Paul", "Elizon", "student", "dept-it", "prog-bsit", "2025-08-12T10:40:00+08:00"],
  ["Mary Grace", "Pepito", "student", "dept-it", "prog-bsit", "2025-08-13T09:05:00+08:00"],
  ["Jerome", "Lapinig", "student", "dept-it", "prog-bsis", "2025-08-13T11:22:00+08:00"],
  ["Angelica", "Sabandal", "student", "dept-it", "prog-bsis", "2025-08-14T15:48:00+08:00"],
  ["Mark Anthony", "Duero", "student", "dept-it", "prog-bsit", "2026-08-10T08:55:00+08:00"],
  ["Christian", "Mabilin", "student", "dept-eng", "prog-bsce", "2025-08-12T13:30:00+08:00"],
  ["Rhea Mae", "Taboada", "student", "dept-eng", "prog-bsce", "2025-08-12T14:02:00+08:00"],
  ["Kenneth", "Arcenal", "student", "dept-eng", "prog-bsee", "2025-08-15T09:41:00+08:00"],
  ["Jessa", "Ompad", "student", "dept-eng", "prog-bsme", "2025-08-15T10:16:00+08:00"],
  ["Ralph Lauren", "Basadre", "student", "dept-eng", "prog-bsee", "2026-08-11T09:20:00+08:00"],
  ["Princess", "Calunod", "student", "dept-educ", "prog-beed", "2025-08-18T08:33:00+08:00"],
  ["Lovely Joy", "Ebarle", "student", "dept-educ", "prog-bsed-math", "2025-08-18T09:12:00+08:00"],
  ["Ariel", "Pongasi", "student", "dept-educ", "prog-bsed-math", "2025-08-18T10:47:00+08:00"],
  ["Shiela Mae", "Gacasan", "student", "dept-educ", "prog-btled", "2025-08-19T14:05:00+08:00", "Inactive"],
  ["Jonalyn", "Dagatan", "student", "dept-educ", "prog-beed", "2026-08-12T11:30:00+08:00"],
  ["Rodel", "Cabigas", "student", "dept-indtech", "prog-bit-auto", "2025-08-20T09:00:00+08:00"],
  ["Jeffrey", "Lamoste", "student", "dept-indtech", "prog-bit-auto", "2025-08-20T09:35:00+08:00"],
  ["Alvin", "Tagalog", "student", "dept-indtech", "prog-bit-elx", "2025-08-20T13:18:00+08:00"],
  ["Ronalyn", "Catayas", "student", "dept-indtech", "prog-bit-elx", "2026-08-13T10:09:00+08:00"],
  ["Camille", "Saberon", "student", "dept-hm", "prog-bshm", "2025-08-21T08:50:00+08:00"],
  ["Hazel Ann", "Monterola", "student", "dept-hm", "prog-bshm", "2025-08-21T09:26:00+08:00"],
  ["Rafael", "Ochea", "student", "dept-hm", "prog-bstm", "2025-08-21T13:44:00+08:00"],
  ["Daisy Mae", "Quiñones", "student", "dept-hm", "prog-bstm", "2025-08-22T10:58:00+08:00"],
  ["Kimberly", "Alcober", "student", "dept-hm", "prog-bshm", "2026-08-14T15:15:00+08:00", "Inactive"],
];

const emailPart = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "");

export const mockUsers: AdminUser[] = seeds.map(([firstName, lastName, role, departmentId, programId, createdAt, status = "Active"], index) => ({
  id: "usr-" + String(index + 1).padStart(3, "0"),
  firstName, lastName, role, departmentId, programId, createdAt, status,
  email: `${emailPart(firstName)}.${emailPart(lastName)}@demo.evsu.edu.ph`,
}));

export const fullName = (user: Pick<AdminUser, "firstName" | "lastName">) => `${user.firstName} ${user.lastName}`;
