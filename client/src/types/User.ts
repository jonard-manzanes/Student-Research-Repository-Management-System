export type UserRole = "student" | "adviser" | "department_head" | "administrator" | "library_staff";

export interface AuthUser {
  id: number;
  student_number?: string | null;
  first_name: string;
  middle_initial?: string | null;
  last_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

export interface RegisterInput {
  department_id: number;
  program_id: number;
  first_name: string;
  middle_initial?: string;
  last_name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export type FacultyRegisterInput = Omit<RegisterInput, "program_id"> & { role: "adviser" | "department_head" };

export type AdviserRegisterInput = Omit<RegisterInput, "program_id">;
