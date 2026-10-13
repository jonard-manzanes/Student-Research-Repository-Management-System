import type { AdminDepartment, AdminProgram } from "../../../types/admin";

// Sample academic structure for demonstration only; not an official EVSU program list.
export const mockDepartments: AdminDepartment[] = [
  { id: "dept-it", code: "IT", name: "Department of Information Technology" },
  { id: "dept-eng", code: "ENG", name: "Department of Engineering" },
  { id: "dept-educ", code: "EDUC", name: "Department of Teacher Education" },
  { id: "dept-indtech", code: "IND", name: "Department of Industrial Technology" },
  { id: "dept-hm", code: "HM", name: "Department of Hospitality Management" },
];

export const mockPrograms: AdminProgram[] = [
  { id: "prog-bsit", code: "BSIT", name: "BS Information Technology", departmentId: "dept-it" },
  { id: "prog-bsis", code: "BSIS", name: "BS Information Systems", departmentId: "dept-it" },
  { id: "prog-bsce", code: "BSCE", name: "BS Civil Engineering", departmentId: "dept-eng" },
  { id: "prog-bsee", code: "BSEE", name: "BS Electrical Engineering", departmentId: "dept-eng" },
  { id: "prog-bsme", code: "BSME", name: "BS Mechanical Engineering", departmentId: "dept-eng" },
  { id: "prog-beed", code: "BEEd", name: "Bachelor of Elementary Education", departmentId: "dept-educ" },
  { id: "prog-bsed-math", code: "BSEd-Math", name: "BSEd major in Mathematics", departmentId: "dept-educ" },
  { id: "prog-btled", code: "BTLEd", name: "Bachelor of Technology and Livelihood Education", departmentId: "dept-educ" },
  { id: "prog-bit-auto", code: "BIT-AT", name: "BIT major in Automotive Technology", departmentId: "dept-indtech" },
  { id: "prog-bit-elx", code: "BIT-ELX", name: "BIT major in Electronics Technology", departmentId: "dept-indtech" },
  { id: "prog-bshm", code: "BSHM", name: "BS Hospitality Management", departmentId: "dept-hm" },
  { id: "prog-bstm", code: "BSTM", name: "BS Tourism Management", departmentId: "dept-hm" },
];
