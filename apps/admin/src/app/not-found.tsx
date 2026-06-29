import { Button } from '@avto05/ui';
import Link from 'next/link';


export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-neutral-50 p-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-neutral-900">Страница не найдена</h1>
        <p className="mt-2 text-sm text-neutral-500">Раздел админки отсутствует или ещё не реализован.</p>
        <Button asChild variant="primary" className="mt-6">
          <Link href="/">На дашборд</Link>
        </Button>
      </div>
    </div>
  );
}
