import type { NavigationConfig } from "../types/navigation.types";

export const navigationConfig: Record<string, NavigationConfig> = {
  student: {
    title: "Student",
    items: [
      { label: "Dashboard", to: "/student", end: true },
      { label: "My Manuscripts", to: "/student/manuscripts" },
      { label: "Submit Manuscript", to: "/student/submit" },
      { label: "Research Repository", to: "/student/repository" },
      { label: "Notifications", to: "/student/notifications" },
      { label: "My Profile", to: "/student/profile" },
    ],
  },
  adviser: {
    title: "Adviser",
    items: [
      { label: "Dashboard", to: "/adviser", end: true },
      { label: "Manuscript Reviews", to: "/adviser/reviews" },
      { label: "My Advisees", to: "/adviser/advisees" },
      { label: "Research Repository", to: "/adviser/repository" },
      { label: "Review History", to: "/adviser/history" },
      { label: "Notifications", to: "/adviser/notifications" },
      { label: "My Profile", to: "/adviser/profile" },
    ],
  },
  department_head: {
    title: "Department Head",
    items: [
      { label: "Dashboard", to: "/head", end: true },
      { label: "Manuscripts", to: "/head/manuscripts" },
      { label: "Research Repository", to: "/head/repository" },
      { label: "Analytics", to: "/head/analytics" },
      { label: "Reports", to: "/head/reports" },
      { label: "Notifications", to: "/head/notifications" },
      { label: "My Profile", to: "/head/profile" },
    ],
  },
  administrator: {
    title: "Administrator",
    items: [
      { label: "Dashboard", to: "/admin", end: true },
      { label: "User Management", to: "/admin/users" },
      { label: "Repository Management", to: "/admin/repository" },
      { label: "Digital Preservation", to: "/admin/digital-preservation" },
      { label: "QR Verification Management", to: "/admin/qr-verification" },
      { label: "Activity Logs", to: "/admin/activity-logs" },
      { label: "System Settings", to: "/admin/settings" },
      { label: "My Profile", to: "/admin/profile" },
    ],
  },
};
