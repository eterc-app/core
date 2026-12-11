import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  Clock,
  CreditCard,
  Globe,
  Heart,
  Lock,
  Mail,
  MapPin,
  Phone,
  Rocket,
  Shield,
  Sparkles,
  Star,
  Target,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const SITE_ICONS: Record<string, LucideIcon> = {
  arrow: ArrowRight,
  award: Award,
  book: BookOpen,
  calendar: Calendar,
  check: Check,
  clock: Clock,
  card: CreditCard,
  globe: Globe,
  heart: Heart,
  lock: Lock,
  mail: Mail,
  pin: MapPin,
  phone: Phone,
  rocket: Rocket,
  shield: Shield,
  sparkles: Sparkles,
  star: Star,
  target: Target,
  users: Users,
  zap: Zap,
};

export const SITE_ICON_OPTIONS = [
  { label: "Arrow", value: "arrow" },
  { label: "Award", value: "award" },
  { label: "Book", value: "book" },
  { label: "Calendar", value: "calendar" },
  { label: "Check", value: "check" },
  { label: "Clock", value: "clock" },
  { label: "Card", value: "card" },
  { label: "Globe", value: "globe" },
  { label: "Heart", value: "heart" },
  { label: "Lock", value: "lock" },
  { label: "Mail", value: "mail" },
  { label: "Pin", value: "pin" },
  { label: "Phone", value: "phone" },
  { label: "Rocket", value: "rocket" },
  { label: "Shield", value: "shield" },
  { label: "Sparkles", value: "sparkles" },
  { label: "Star", value: "star" },
  { label: "Target", value: "target" },
  { label: "Users", value: "users" },
  { label: "Zap", value: "zap" },
] as const;

export function SiteIcon({
  name,
  size = 24,
  color,
  className,
}: {
  name?: string;
  size?: number;
  color?: string;
  className?: string;
}) {
  const Icon = SITE_ICONS[String(name ?? "")] ?? Sparkles;
  return <Icon size={size} color={color || "currentColor"} className={className} aria-hidden="true" />;
}
