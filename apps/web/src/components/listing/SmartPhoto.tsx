import { cn } from '@avto05/ui';
import Image from 'next/image';

export interface SmartPhotoProps {
  src: string;
  alt: string;
  sizes: string;
  /** Маленькая копия для размытой подложки: не тянем full-кадр дважды. */
  backdropSrc?: string;
  priority?: boolean;
  /**
   * contain — фото видно целиком, свободные поля заполняет размытая копия.
   * cover — обычная обрезка по центру (для маленьких превью).
   */
  fit?: 'contain' | 'cover';
  className?: string;
  imageClassName?: string;
}

/**
 * Фото объявления в фиксированном окне. Пользовательские снимки приходят
 * с разными пропорциями (портрет, квадрат, панорама), поэтому при contain
 * подкладываем размытую копию того же кадра: окно не выглядит пустым,
 * а автомобиль не обрезается.
 */
export function SmartPhoto({
  src,
  alt,
  sizes,
  backdropSrc,
  priority = false,
  fit = 'contain',
  className,
  imageClassName,
}: SmartPhotoProps) {
  const contain = fit === 'contain';
  return (
    <span className={cn('relative block h-full w-full overflow-hidden bg-neutral-100', className)}>
      {contain ? (
        <Image
          src={backdropSrc ?? src}
          alt=""
          aria-hidden
          fill
          sizes={sizes}
          className="scale-110 object-cover opacity-75 blur-2xl"
          style={{ objectFit: 'cover' }}
        />
      ) : null}
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={imageClassName}
        style={{ objectFit: contain ? 'contain' : 'cover' }}
      />
    </span>
  );
}
