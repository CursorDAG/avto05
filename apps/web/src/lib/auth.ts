import { cookies } from 'next/headers';

interface Session {
  user: {
    id: string;
    email: string;
    role: 'USER' | 'ADMIN' | 'MODERATOR';
  };
}

export async function getServerSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('accessToken')?.value;

  if (!token) {
    return null;
  }

  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const res = await fetch(`${apiUrl}/api/me`, {
      headers: {
        Cookie: `accessToken=${token}`,
      },
    });

    if (!res.ok) {
      return null;
    }

    const user = await res.json();
    return { user };
  } catch (error) {
    console.error('Session fetch error:', error);
    return null;
  }
}
