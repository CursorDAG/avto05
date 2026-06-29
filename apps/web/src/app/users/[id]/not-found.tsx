import Link from 'next/link';

export default function UserNotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">Продавец не найден</h1>
      <p className="text-slate-600">
        Возможно, профиль был удалён или ссылка неверна.
      </p>
      <Link
        href="/"
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        На главную
      </Link>
    </main>
  );
}
