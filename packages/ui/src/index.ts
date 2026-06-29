/**
 * Точка входа UI-пакета Avto05.ru.
 * Источник правды по токенам — docs/DESIGN_SYSTEM.md.
 */

export { Button, buttonVariants, type ButtonProps } from './components/Button';
export { Input, inputVariants, type InputProps } from './components/Input';
export { PasswordInput, type PasswordInputProps } from './components/PasswordInput';
export {
  OtpInput,
  type OtpInputProps,
  type OtpInputHandle,
} from './components/OtpInput';
export { CaptchaWidget, type CaptchaWidgetProps } from './components/CaptchaWidget';
export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  cardVariants,
  type CardProps,
} from './components/Card';
export { Badge, badgeVariants, type BadgeProps } from './components/Badge';
export {
  DealerTypeBadge,
  type DealerTypeBadgeProps,
  type DealerTypeKind,
} from './components/DealerTypeBadge';
export {
  PartConditionBadge,
  type PartConditionBadgeProps,
  type PartConditionKind,
} from './components/PartConditionBadge';
export { PartNumberChip, type PartNumberChipProps } from './components/PartNumberChip';
export {
  PartsCategoryCard,
  type PartsCategoryCardProps,
} from './components/PartsCategoryCard';
export {
  KindSelector,
  type KindSelectorProps,
  type KindSelectorOption,
  type ListingKindOption,
} from './components/KindSelector';
export {
  CompatibilityPickerPreview,
  type CompatibilityPickerProps as CompatibilityPickerPreviewProps,
  type CompatibilityRowData,
} from './components/CompatibilityPicker';
export {
  Logo,
  logoFull,
  logoMark,
  logoMonoDark,
  logoMonoLight,
  type LogoProps,
  type LogoVariant,
} from './components/Logo';

export { cn } from './lib/cn';
