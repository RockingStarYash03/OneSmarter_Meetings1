import { BarChart3, CalendarDays, Headphones, LayoutDashboard, Settings, Video } from "lucide-react";
import type { Principal } from "../../api";

export const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "meetings", label: "My meetings", icon: Video },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "devices", label: "Device check", icon: Headphones },
  { id: "settings", label: "Settings & security", icon: Settings },
  { id: "analytics", label: "Admin analytics", icon: BarChart3 },
] as const;

export type Page = typeof navigation[number]["id"];

export function allowedPages(role: Principal["role"]) {
  return navigation.filter(item => item.id !== "analytics" || role === "admin");
}

export function pageFromHash(role: Principal["role"]): Page {
  return allowedPages(role).find(item => item.id === location.hash.slice(1))?.id ?? "overview";
}
