import {
  CalendarDays,
  Car,
  CircleDollarSign,
  CircleEllipsis,
  ClipboardList,
  Compass,
  Gift,
  GraduationCap,
  HandCoins,
  Handshake,
  HeartHandshake,
  House,
  Landmark,
  Megaphone,
  Package,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { FinanceKind } from "@/lib/finance";

// Each known category gets a recognisable icon so the ledger reads at a glance;
// anything a team member types themselves falls back to a neutral mark.
const expenseIcons: Record<string, LucideIcon> = {
  "Ministry & programmes": HeartHandshake,
  "Rent & utilities": House,
  "Transport & travel": Car,
  "Salaries & honoraria": Users,
  "Equipment & supplies": Package,
  "Media & communication": Megaphone,
  "Events & conferences": CalendarDays,
  "Missions & outreach": Compass,
  Administration: ClipboardList,
  "Other expenses": CircleEllipsis,
};

const incomeIcons: Record<string, LucideIcon> = {
  "Offerings & tithes": HandCoins,
  Donations: Gift,
  Partnerships: Handshake,
  "Course & training fees": GraduationCap,
  "Product sales": ShoppingBag,
  Grants: Landmark,
  "Other income": CircleDollarSign,
};

export function categoryIcon(category: string, kind: FinanceKind): LucideIcon {
  if (kind === "income") return incomeIcons[category] ?? CircleDollarSign;
  return expenseIcons[category] ?? CircleEllipsis;
}

const tones = [
  { background: "#fdeee8", color: "#c2410c" },
  { background: "#eef4ec", color: "#1f7a4d" },
  { background: "#eef0f8", color: "#414d8a" },
  { background: "#fbf2e3", color: "#a16207" },
  { background: "#f7eef7", color: "#7e3a7e" },
  { background: "#e8f3f4", color: "#0f6f78" },
] as const;

// The tone follows the category name, so a category keeps its colour everywhere.
export function categoryTone(category: string) {
  let hash = 0;
  for (const character of category) hash = (hash * 31 + character.charCodeAt(0)) % 9973;
  return tones[hash % tones.length]!;
}
