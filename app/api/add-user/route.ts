import { NextRequest, NextResponse } from 'next/server';
import { createLocalUser } from '@/lib/localUsers';
import { requireFamily } from '@/lib/serverAuth';

// Adds a family member profile. Only a signed-in family member can call it:
//   POST /api/add-user  { "name": "<user name>" }   (with the session token)
export async function POST(request: NextRequest) {
  const auth = await requireFamily(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => ({}));
    const userName = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : '';
    if (!userName) {
      return NextResponse.json({ success: false, error: 'Missing "name"' }, { status: 400 });
    }

    // createLocalUser returns the existing user if the name is already taken
    const user = await createLocalUser(userName);

    return NextResponse.json({
      success: true,
      user: { id: user.id, name: user.name, created_at: user.created_at },
    });
  } catch (error) {
    console.error('add-user failed', error);
    return NextResponse.json({ success: false, error: 'הוספת המשתמש נכשלה' }, { status: 500 });
  }
}
