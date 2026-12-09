import type { CSSProperties } from 'react';
import {
  Utensils, ShoppingBag, ShoppingCart, Bus, House, Gamepad2, HeartPulse, GraduationCap, Shirt, Smartphone,
  Gift, Plane, Coffee, Baby, PawPrint, Car, Zap, Wifi, Film, Dumbbell, Wallet, Briefcase, TrendingUp, Award,
  PiggyBank, Banknote, CreditCard, Landmark, Coins, Ellipsis, Receipt, Users, Sparkles, Fuel, BookOpen,
  MessageCircle, Music, Wine, Pill, Scissors, Train, Bike, Gem, Hammer, Umbrella, Laptop, Cake, Apple,
  CircleDollarSign, ChartCandlestick, HandCoins, ArrowLeftRight, Repeat, Target, Tags, Palette, Lock,
  Database, Info, type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, coffee: Coffee, apple: Apple, cake: Cake, wine: Wine,
  bag: ShoppingBag, cart: ShoppingCart, shirt: Shirt, gem: Gem, scissors: Scissors,
  bus: Bus, train: Train, car: Car, fuel: Fuel, bike: Bike, plane: Plane,
  home: House, zap: Zap, wifi: Wifi, phone: Smartphone, laptop: Laptop, hammer: Hammer,
  game: Gamepad2, film: Film, music: Music, gym: Dumbbell, book: BookOpen, edu: GraduationCap,
  health: HeartPulse, pill: Pill, baby: Baby, pet: PawPrint, users: Users, gift: Gift,
  umbrella: Umbrella, sparkles: Sparkles, receipt: Receipt,
  wallet: Wallet, briefcase: Briefcase, trending: TrendingUp, award: Award, piggy: PiggyBank,
  cash: Banknote, card: CreditCard, bank: Landmark, coins: Coins, dollar: CircleDollarSign,
  stock: ChartCandlestick, handcoins: HandCoins, chat: MessageCircle, more: Ellipsis,
};

/** 界面用图标（不出现在分类图标选择中） */
const UI_ICONS: Record<string, LucideIcon> = {
  transfer: ArrowLeftRight, repeat: Repeat, target: Target, tags: Tags, palette: Palette,
  lock: Lock, database: Database, info: Info,
};

export const ICON_KEYS = Object.keys(ICONS);
Object.assign(ICONS, UI_ICONS);

export function Icon({ name, size = 20, style }: { name: string; size?: number; style?: CSSProperties }) {
  const C = ICONS[name] || Ellipsis;
  return <C size={size} strokeWidth={2} style={style} />;
}

export function CatIcon({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span
      className="cat-icon"
      style={{ width: size, height: size, background: `${color}1f`, color }}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} />
    </span>
  );
}
