import { NextResponse } from 'next/server';

import { getServerSession } from '@/lib/auth';

export async function GET(request: Request) {
  const session = await getServerSession();

  if (!session?.user || (session.user.role !== 'ADMIN' && session.user.role !== 'MODERATOR')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/v1';
    const res = await fetch(`${apiUrl}/admin/moderation/stats`, {
      headers: {
        Cookie: request.headers.get('cookie') || '',
      },
    });

    if (!res.ok) {
      throw new Error(`API error: ${res.status}`);
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Stats fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
