import { NextRequest, NextResponse } from 'next/server';
import { createPurchaseRecord, fetchPurchaseRecords, fetchPurchaseRecordsByListId } from '@/lib/purchaseRecords';
import { requireFamily } from '@/lib/serverAuth';

const MAX_ITEMS = 400;

export async function POST(request: NextRequest) {
  const auth = await requireFamily(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    const { userId, groceryListId, storeName, purchaseDate, totalAmount, source, receiptImageUrl, rawText, items } = body;

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json({ success: false, error: 'userId is required' }, { status: 400 });
    }
    if (!items || !Array.isArray(items) || items.length > MAX_ITEMS) {
      return NextResponse.json({ success: false, error: 'items array is required' }, { status: 400 });
    }

    const record = await createPurchaseRecord({
      userId,
      groceryListId: groceryListId || null,
      storeName: storeName || null,
      purchaseDate: purchaseDate || null,
      totalAmount: totalAmount != null ? totalAmount : null,
      source: source || 'copy_paste',
      receiptImageUrl: receiptImageUrl || null,
      rawText: typeof rawText === 'string' ? rawText.slice(0, 60_000) : null,
      items,
    });

    return NextResponse.json({ success: true, data: record });
  } catch (error) {
    console.error('purchase-records POST failed', error);
    return NextResponse.json({ success: false, error: 'שמירת הקנייה נכשלה. נסו שוב.' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireFamily(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const listId = searchParams.get('listId');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'userId is required' }, { status: 400 });
    }

    const records = listId
      ? await fetchPurchaseRecordsByListId(listId, userId)
      : await fetchPurchaseRecords(userId);

    return NextResponse.json({ success: true, data: records });
  } catch (error) {
    console.error('purchase-records GET failed', error);
    return NextResponse.json({ success: false, error: 'טעינת הקניות נכשלה' }, { status: 500 });
  }
}
