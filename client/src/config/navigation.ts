import type { NavigationConfig } from "../types/navigation.types";

export const navigationConfig: Record<string, NavigationConfig> = {
  student: {
    title: "Student",
    items: [
      { label: "Dashboard", to: "/student", end: true, group: "Workspace" },
      { label: "My Manuscripts", to: "/student/manuscripts", group: "Workspace" },
      { label: "Submit Manuscript", to: "/student/submit", group: "Workspace" },
      { label: "Research Repository", to: "/student/repository", group: "Workspace" },
      { label: "Notifications", to: "/student/notifications", group: "Account" },
      { label: "My Profile", to: "/student/profile", group: "Account" },
    ],
  },
  adviser: {
    title: "Adviser",
    items: [
      { label: "Dashboard", to: "/adviser", end: true, group: "Workspace" },
      { label: "Manuscript Reviews", to: "/adviser/reviews", group: "Workspace" },
      { label: "My Advisees", to: "/adviser/advisees", group: "Workspace" },
      { label: "Research Repository", to: "/adviser/repository", group: "Workspace" },
      { label: "Review History", to: "/adviser/history", group: "Workspace" },
      { label: "Notifications", to: "/adviser/notifications", group: "Account" },
      { label: "My Profile", to: "/adviser/profile", group: "Account" },
    ],
  },
  department_head: {
    title: "Department Head",
    items: [
      { label: "Dashboard", to: "/head", end: true, group: "Workspace" },
      { label: "Manuscripts", to: "/head/manuscripts", group: "Workspace" },
      { label: "Advisers", to: "/head/advisers", group: "Workspace" },
      { label: "Enrollment Management", to: "/head/enrollment", group: "Workspace" },
      { label: "Research Repository", to: "/head/repository", group: "Workspace" },
      { label: "Analytics", to: "/head/analytics", group: "Insights" },
      { label: "Notifications", to: "/head/notifications", group: "Account" },
      { label: "My Profile", to: "/head/profile", group: "Account" },
    ],
  },
  administrator: {
    title: "Administrator",
    items: [
      { label: "Dashboard", to: "/admin", end: true, group: "Workspace" },
      { label: "User Management", to: "/admin/users", group: "Workspace" },
      { label: "Repository Management", to: "/admin/repository", group: "Workspace" },
      { label: "QR Verification Management", to: "/admin/qr-verification", group: "Workspace" },
      { label: "Activity Logs", to: "/admin/activity-logs", group: "Insights" },
      { label: "Analytics & Reports", to: "/admin/analytics-reports", group: "Insights" },
    ],
  },
  library_staff: {
    title: "Library Staff",
    items: [
      { label: "Dashboard", to: "/library", end: true, group: "Workspace" },
      { label: "Digital Repository", to: "/library/repository", group: "Workspace" },
      { label: "Import Past Repository", to: "/library/import", group: "Workspace" },
    ],
  },
};
