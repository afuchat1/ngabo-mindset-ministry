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
