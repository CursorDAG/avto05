import { LoginForm } from './LoginForm';

interface LoginPageProps {
  searchParams: Promise<{ reason?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { reason } = await searchParams;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-neutral-50 p-4">
      <LoginForm reason={reason ?? null} />
    </div>
  );
}
