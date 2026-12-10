'use client';

import { useEffect, useState, useRef } from 'react';
import { toast } from 'sonner';
import { fetchGroceryLists, fetchGroceryListsWithItemCount, createGroceryList, deleteGroceryList, markListAsCompleted, updateGroceryListTitle, getGroceryListById, updateListTotalCost, updateListStatus, GroceryList } from '@/lib/groceryLists';
import ShoppingView from '@/components/ShoppingView';
import { fetchPurchaseRecordsByListId, fetchStandalonePurchaseRecords, deletePurchaseRecord, PurchaseRecordWithItems } from '@/lib/purchaseRecords';
import { fetchGroceryItems, createGroceryItem, deleteGroceryItem, updateGroceryItem, incrementGroceryItemQuantity, getAllItemNames, getItemCategoryByName, GroceryItem } from '@/lib/groceryItems';
import { uploadItemImage } from '@/lib/storage';
import { getShoppingItemByName, upsertShoppingItemImageByName, normalizeItemName, upsertShoppingItemToCatalog, forceUpdateShoppingItemByName } from '@/lib/shoppingItems';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, ShoppingCart, Plus, Trash2, Minus, CheckCircle2, X, Bot, Camera, ChevronDown, User, Menu, Receipt, Settings2, Ban, Undo2, Search } from 'lucide-react';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getCatalogWithMeta, CatalogEntry } from '@/lib/catalogView';
import CategoryBar from '@/components/catalog/CategoryBar';
import ProductGrid from '@/components/catalog/ProductGrid';
import CartBar from '@/components/catalog/CartBar';
import { Sidebar } from '@/components/Sidebar';
import { AssistantPanel } from '@/app/components/AssistantPanel';
import { ImportReceiptPanel } from '@/app/components/ImportReceiptPanel';
// ItemMatchSettings is now a dedicated page at /settings
import { t } from '@/lib/translations';
import { fetchLocalUsers, LocalUser } from '@/lib/localUsers';
import { resolveItemDisplayInfo } from '@/lib/itemAliases';
import { CATEGORIES, MOST_ORDERED, MOST_ORDERED_MIN_FREQUENCY } from '@/lib/categories';
import { getItemAveragePrice, getItemAveragePrices, recordPrices } from '@/lib/itemPrices';
import { getDailyPriceRecommendationForList, DailyPriceRecommendationResult } from '@/lib/analytics';
import { GroceryItemRow } from '@/components/GroceryItemRow';
import { useIsMobile } from '@/lib/useIsMobile';
import { SuggestionsRail } from '@/components/SuggestionsRail';
import { getListSuggestions, getUsualSpend, ItemSuggestion, SuggestionKind } from '@/lib/suggestions';
import { ReadyCheckDialog } from '@/components/ReadyCheckDialog';
import { getDismissed, dismissForList, dismissForever } from '@/lib/suggestionDismiss';
import { CheapestStoreBanner } from '@/components/CheapestStoreBanner';
import { suggestCategory, categorizeWithAI } from '@/lib/autoCategory';
import { guessCategoryByKeywords } from '@/lib/categoryKeywords';
import { parseBulkItems, splitQuantity } from '@/lib/bulkAdd';
import { rankItemNames, matchFamilyItem } from '@/lib/itemSearch';
import { CategoryGroup, CollapseAllButton } from '@/components/CategoryGroup';
import { groupItemsByCategory, useCollapsedCategories } from '@/lib/categoryGroups';
import { apiFetch } from '@/lib/apiFetch';

export default function Home() {
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [activeUserName, setActiveUserName] = useState<string | null>(null);
  const [users, setUsers] = useState<LocalUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [lists, setLists] = useState<GroceryList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('ללא קטגוריה');
  // True once the user picks a category by hand: stops auto-suggest from
  // overwriting it, and makes their choice win in the shared catalog.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [categoryAutoSource, setCategoryAutoSource] = useState<string | null>(null);
  const [categorizing, setCategorizing] = useState(false);
  const [newItemQuantity, setNewItemQuantity] = useState(1);
  const [newItemPrice, setNewItemPrice] = useState<string>('');
  const [priceDialogItem, setPriceDialogItem] = useState<GroceryItem | null>(null);
  const [priceDialogValue, setPriceDialogValue] = useState<string>('');
  const [loadingItems, setLoadingItems] = useState(false);
  const [addingItem, setAddingItem] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [allItemNames, setAllItemNames] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState<string[]>([]);
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  const [completeListTotalCost, setCompleteListTotalCost] = useState('');
  const [completingListId, setCompletingListId] = useState<string | null>(null);
  const [purchasedItemsExpanded, setPurchasedItemsExpanded] = useState(false);
  const [unavailableItemsExpanded, setUnavailableItemsExpanded] = useState(true);
  const [sidebarRefreshTrigger, setSidebarRefreshTrigger] = useState(0);
  const [viewingPreviousListId, setViewingPreviousListId] = useState<string | null>(null);
  const [previousListMeta, setPreviousListMeta] = useState<GroceryList | null>(null);
  const [previousListItems, setPreviousListItems] = useState<GroceryItem[]>([]);
  const [loadingPreviousItems, setLoadingPreviousItems] = useState(false);
  const [priorCostInput, setPriorCostInput] = useState('');
  const [updatingPriorCost, setUpdatingPriorCost] = useState(false);
  const [showDeletePreviousDialog, setShowDeletePreviousDialog] = useState(false);
  const [listToDelete, setListToDelete] = useState<string | null>(null);
  const [deletingPreviousList, setDeletingPreviousList] = useState(false);
  const [showDeletePurchaseDialog, setShowDeletePurchaseDialog] = useState(false);
  const [purchaseToDelete, setPurchaseToDelete] = useState<string | null>(null);
  const [deletingStandalonePurchase, setDeletingStandalonePurchase] = useState(false);
  const [editingListTitle, setEditingListTitle] = useState(false);
  const [listTitle, setListTitle] = useState('');
  const [updatingListTitle, setUpdatingListTitle] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingImageForItem, setUploadingImageForItem] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const newItemNameInputRef = useRef<HTMLInputElement | null>(null);
  const addItemFormRef = useRef<HTMLDivElement | null>(null);
  const [showFab, setShowFab] = useState(false);
  const [sortMode, setSortMode] = useState<'category' | 'alpha'>('category');
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [selectionModeActive, setSelectionModeActive] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showImportReceipt, setShowImportReceipt] = useState(false);
  const [importUnlinked, setImportUnlinked] = useState(false); // opened from sidebar: not tied to a list
  const isMobile = useIsMobile();
  // A receipt shared into the app from the Android share sheet (see app/sw.ts).
  const [sharedReceipt, setSharedReceipt] = useState<{ files?: File[]; link?: string } | null>(null);
  // showMatchSettings removed - settings is now a dedicated /settings page
  const [previousListPurchases, setPreviousListPurchases] = useState<PurchaseRecordWithItems[]>([]);
  const [standalonePurchases, setStandalonePurchases] = useState<PurchaseRecordWithItems[]>([]);
  const [viewingStandalonePurchaseId, setViewingStandalonePurchaseId] = useState<string | null>(null);
  const [viewingStandalonePurchase, setViewingStandalonePurchase] = useState<PurchaseRecordWithItems | null>(null);
  const [completedListsForDropdown, setCompletedListsForDropdown] = useState<GroceryList[]>([]);
  const [purchaseDisplayInfo, setPurchaseDisplayInfo] = useState<Map<string, { canonicalName: string; imageUrl: string | null }>>(new Map());
  const [marketBanner, setMarketBanner] = useState<DailyPriceRecommendationResult | null>(null);
  const [priceRefreshing, setPriceRefreshing] = useState(false);
  // History-based suggestions (computed once per user; filtered against the list on render)
  const [historySuggestions, setHistorySuggestions] = useState<Record<SuggestionKind, ItemSuggestion[]> | null>(null);
  // Bumped when a suggestion is dismissed, to re-read the dismissed set.
  const [dismissVersion, setDismissVersion] = useState(0);
  const [showReadyCheck, setShowReadyCheck] = useState(false);
  const [usualSpend, setUsualSpend] = useState<number | null>(null);
  const [marketRefreshTrigger, setMarketRefreshTrigger] = useState(0);
  // Storefront catalog (supermarket-style front page)
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [catalogRefreshTrigger, setCatalogRefreshTrigger] = useState(0);
  const [busyCatalogNames, setBusyCatalogNames] = useState<Set<string>>(new Set());
  const [showAddItemDialog, setShowAddItemDialog] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  // Build mode = planning the list (storefront); shop mode = collecting in-store.
  // Derived from the list's persisted status so both family devices agree.
  const [uiMode, setUiMode] = useState<'build' | 'shop'>('build');
  // Average prices (from personal history) for items in the current list, used
  // as a fallback so the basket total reflects items added without a stored price.
  const [listAvgPrices, setListAvgPrices] = useState<Map<string, number>>(new Map());
  const { collapsed: collapsedCats, toggle: toggleCat, setAll: setAllCats } = useCollapsedCategories(selectedListId);


  // Load all item names for autocomplete from global catalog (shopping_items)
  // This is shared across all users for learning/suggestions
  useEffect(() => {
    if (!activeUserId) {
      setAllItemNames([]);
      return;
    }

    let cancelled = false;
    const userId = activeUserId;
    async function loadItemNames() {
      try {
        const names = await getAllItemNames(userId);
        if (cancelled) return;
        setAllItemNames(names);
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to load item names:', err);
      }
    }
    loadItemNames();
    return () => { cancelled = true; };
  }, [activeUserId]);

  // Load standalone purchases when active user changes
  useEffect(() => {
    if (!activeUserId) {
      setStandalonePurchases([]);
      return;
    }
    let cancelled = false;
    fetchStandalonePurchaseRecords(activeUserId)
      .then(data => { if (!cancelled) setStandalonePurchases(data); })
      .catch(() => { if (!cancelled) setStandalonePurchases([]); });
    return () => { cancelled = true; };
  }, [activeUserId]);

  // Load users and active user name
  useEffect(() => {
    let cancelled = false;
    async function loadUsers() {
      try {
        const loadedUsers = await fetchLocalUsers();
        if (cancelled) return;
        setUsers(loadedUsers);

        if (loadedUsers.length === 0) {
          setLoadingUsers(false);
          return;
        }

        const storedUserId = localStorage.getItem('active_user_id');
        const validStored = storedUserId && loadedUsers.some((u) => u.id === storedUserId);
        const currentValid = activeUserId && loadedUsers.some((u) => u.id === activeUserId);

        if (!currentValid) {
          const nextId = validStored ? storedUserId! : loadedUsers[0].id;
          setActiveUserId(nextId);
          localStorage.setItem('active_user_id', nextId);
          const user = loadedUsers.find((u) => u.id === nextId);
          setActiveUserName(user?.name || null);
        } else if (activeUserId) {
          const activeUser = loadedUsers.find((u) => u.id === activeUserId);
          setActiveUserName(activeUser?.name || null);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to load users:', err);
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    }
    loadUsers();
    return () => { cancelled = true; };
  }, [activeUserId]);

  // Update active user name when activeUserId changes
  useEffect(() => {
    if (!activeUserId) {
      setActiveUserName(null);
      return;
    }
    const activeUser = users.find(u => u.id === activeUserId);
    setActiveUserName(activeUser?.name || null);
  }, [activeUserId, users]);

  // Reset state when user changes (BEFORE loading new lists)
  useEffect(() => {
    // Immediately reset all user-specific state
    setSelectedListId(null);
    setItems([]);
    setLists([]);
    setListTitle('');
    setNewItemName('');
    setNewItemCategory('ללא קטגוריה');
    setCategoryTouched(false);
    setCategoryAutoSource(null);
    setNewItemQuantity(1);
    setSelectedImageFile(null);
    setImagePreview(null);
    setShowSuggestions(false);
  }, [activeUserId]);

  // Load lists when active user changes
  useEffect(() => {
    if (!activeUserId) {
      return;
    }

    let cancelled = false;
    const userId = activeUserId;
    async function loadLists() {
      try {
        const loadedLists = await fetchGroceryLists(userId);
        if (cancelled) return;
        setLists(loadedLists);
        if (loadedLists.length > 0) {
          setSelectedListId(loadedLists[0].id);
          setListTitle(loadedLists[0].title);
        } else {
          try {
            const defaultTitle = 'רשימה חדשה';
            const newList = await createGroceryList(userId, defaultTitle);
            if (cancelled) return;
            setLists([newList]);
            setSelectedListId(newList.id);
            setListTitle(newList.title);
          } catch (createErr) {
            if (cancelled) return;
            toast.error('נכשל ביצירת רשימה חדשה', {
              description: createErr instanceof Error ? createErr.message : 'Unknown error',
            });
            setSelectedListId(null);
            setListTitle('');
          }
        }
      } catch (err) {
        if (cancelled) return;
        toast.error(t.failedToLoadLists, {
          description: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }
    loadLists();
    return () => { cancelled = true; };
  }, [activeUserId]);

  // Load items when selected list or active user changes
  useEffect(() => {
    setSelectedItemIds(new Set());
    setSelectionModeActive(false);
    if (!selectedListId || !activeUserId) {
      setItems([]);
      return;
    }

    let cancelled = false;
    const listId = selectedListId;
    const userId = activeUserId;
    setLoadingItems(true);
    async function loadItems() {
      try {
        const loadedItems = await fetchGroceryItems(listId, userId);
        if (cancelled) return;
        setItems(loadedItems);
      } catch (err) {
        if (cancelled) return;
        toast.error(t.failedToLoadItems, {
          description: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        if (!cancelled) setLoadingItems(false);
      }
    }
    loadItems();
    return () => { cancelled = true; };
  }, [selectedListId, activeUserId]);

  useEffect(() => {
    if (!activeUserId) return;
    const listNames = items.filter((i) => !i.purchased).map((i) => i.name);
    if (!listNames.length) {
      setMarketBanner(null);
      return;
    }
    let cancelled = false;
    // Debounced: quantity taps and quick adds change `items` many times in a row.
    const timer = setTimeout(() => {
      getDailyPriceRecommendationForList(activeUserId, listNames)
        .then((result) => {
          if (cancelled) return;
          setMarketBanner(result);
        })
        .catch((err) => console.error("Failed to load market price banner:", err));
    }, 800);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [activeUserId, items, marketRefreshTrigger]);

  // Re-price the current list now (small budget; recently priced items are skipped).
  const handleRefreshPrices = async () => {
    if (!activeUserId || priceRefreshing) return;
    const names = items.filter((i) => !i.purchased).map((i) => i.name);
    if (!names.length) return;
    setPriceRefreshing(true);
    try {
      const res = await apiFetch('/api/refresh-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: activeUserId, items: names }),
      });
      const stats = await res.json();
      if (!res.ok) throw new Error(stats?.error || 'refresh failed');
      if (stats.priced > 0) {
        toast.success(`עודכנו מחירים ל-${stats.priced} פריטים`);
      } else if (stats.skippedFresh > 0 && stats.priced === 0 && stats.unmapped?.length === 0) {
        toast.info('המחירים כבר עדכניים');
      } else if (stats.stoppedEarly === 'quota') {
        toast.error('נגמרה מכסת הבדיקות להיום — נסה מחר');
      } else {
        toast.info('לא נמצאו מחירים חדשים', {
          description: stats.unmapped?.length ? `אין ברקוד ל-${stats.unmapped.length} פריטים — סריקת קבלה תעזור` : undefined,
        });
      }
      setMarketRefreshTrigger((n) => n + 1);
      setCatalogRefreshTrigger((n) => n + 1);
    } catch {
      toast.error('רענון המחירים נכשל');
    } finally {
      setPriceRefreshing(false);
    }
  };

  // Load the storefront catalog (user's items + prices + frequency)
  useEffect(() => {
    if (!activeUserId) {
      setCatalog([]);
      return;
    }
    let cancelled = false;
    setLoadingCatalog(true);
    getCatalogWithMeta(activeUserId)
      .then((entries) => { if (!cancelled) setCatalog(entries); })
      .catch((err) => console.error('Failed to load catalog:', err))
      .finally(() => { if (!cancelled) setLoadingCatalog(false); });
    return () => { cancelled = true; };
  }, [activeUserId, catalogRefreshTrigger]);

  // Receipt shared into the installed app: the service worker stashed the
  // files/link in a cache and redirected here with ?shared-receipt.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('shared-receipt') || !('caches' in window)) return;
    window.history.replaceState(null, '', window.location.pathname);
    (async () => {
      try {
        const cache = await caches.open('shared-receipts');
        const files: File[] = [];
        let link: string | undefined;
        for (const req of await cache.keys()) {
          const res = await cache.match(req);
          if (!res) continue;
          if (req.url.endsWith('/link')) link = await res.text();
          else {
            const name = decodeURIComponent(res.headers.get('x-file-name') || 'receipt');
            files.push(new File([await res.blob()], name, { type: res.headers.get('content-type') || '' }));
          }
          await cache.delete(req);
        }
        if (files.length || link) {
          setSharedReceipt({ files: files.length ? files : undefined, link: files.length ? undefined : link });
          setShowImportReceipt(true);
        }
      } catch { /* nothing shared */ }
    })();
  }, []);

  useEffect(() => {
    if (!activeUserId) { setUsualSpend(null); return; }
    getUsualSpend(activeUserId).then(setUsualSpend).catch(() => setUsualSpend(null));
  }, [activeUserId]);

  // Purchase-history suggestions for building the next list.
  useEffect(() => {
    if (!activeUserId) { setHistorySuggestions(null); return; }
    let cancelled = false;
    getListSuggestions(activeUserId, [])
      .then((s) => { if (!cancelled) setHistorySuggestions(s); })
      .catch((err) => console.error('Failed to load suggestions:', err));
    return () => { cancelled = true; };
  }, [activeUserId, catalogRefreshTrigger]);

  // Load average prices (from history) for the current list's items, so the
  // basket total can fall back to them when an item has no stored estimated_price.
  useEffect(() => {
    if (!activeUserId || items.length === 0) {
      setListAvgPrices(new Map());
      return;
    }
    let cancelled = false;
    const names = items.map((i) => i.name);
    getItemAveragePrices(activeUserId, names)
      .then((map) => { if (!cancelled) setListAvgPrices(map); })
      .catch((err) => console.error('Failed to load list avg prices:', err));
    return () => { cancelled = true; };
  }, [activeUserId, items]);

  // Lock background scroll while the mobile cart sheet is open so touch-scrolling
  // stays inside the sheet instead of moving the product grid behind it.
  useEffect(() => {
    if (!cartOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [cartOpen]);

  // Auto-suggest a category while typing (history, then keyword dictionary).
  // The AI fallback runs only on submit, so typing never costs an API call.
  useEffect(() => {
    if (categoryTouched || !activeUserId) return;
    const name = newItemName.trim();
    if (name.length < 2) {
      setNewItemCategory('ללא קטגוריה');
      setCategoryAutoSource(null);
      return;
    }
    let cancelled = false;
    const keyword = guessCategoryByKeywords(name);
    const timer = setTimeout(async () => {
      const known = await getItemCategoryByName(name, activeUserId);
      if (cancelled) return;
      const fromHistory = known && known !== 'ללא קטגוריה' ? known : null;
      const picked = fromHistory || keyword;
      setNewItemCategory(picked || 'ללא קטגוריה');
      setCategoryAutoSource(picked ? (fromHistory ? 'לפי היסטוריה' : 'הוצע אוטומטית') : null);
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [newItemName, categoryTouched, activeUserId]);

  // Filter suggestions based on input
  useEffect(() => {
    if (newItemName.trim().length > 0) {
      // The family's own items first (typos tolerated), then the shared catalog.
      const filtered = rankItemNames(newItemName, catalog, allItemNames);
      setFilteredSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
    } else {
      setFilteredSuggestions([]);
      setShowSuggestions(false);
    }
  }, [newItemName, allItemNames, catalog]);

  // Handle scroll for FAB visibility
  useEffect(() => {
    const handleScroll = () => {
      setShowFab(window.scrollY > 200);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListId || !newItemName.trim() || !activeUserId) return;

    const userId = activeUserId;
    const itemName = newItemName.trim();
    
    // Step 0: Verify that selectedListId belongs to activeUserId
    try {
      const listBelongsToUser = lists.find(l => l.id === selectedListId && l.local_user_id === userId);
      if (!listBelongsToUser) {
        toast.error('רשימה לא נמצאה או שאין לך גישה אליה', { duration: 3000 });
        setSelectedListId(null);
        return;
      }
    } catch (verifyErr) {
      toast.error('שגיאה באימות הרשימה', {
        description: verifyErr instanceof Error ? verifyErr.message : 'Unknown error',
        duration: 3000,
      });
      return;
    }
    
    setAddingItem(true);
    
    try {
      // Step 0.5: Normalize and check for duplicates
      const normalizedNewName = normalizeItemName(itemName);
      const existingItem = items.find(item => {
        if (item.list_id !== selectedListId) return false;
        const normalizedExistingName = normalizeItemName(item.name);
        return normalizedExistingName === normalizedNewName;
      });
      
      if (existingItem) {
        toast.error('הפריט כבר קיים', { duration: 2000 });
        setAddingItem(false);
        return;
      }
      
      // Determine category
      let categoryToUse = newItemCategory;
      if (categoryToUse === 'ללא קטגוריה') {
        const suggested = await suggestCategory(itemName, userId);
        if (suggested) categoryToUse = suggested.category;
      }

      let imageUrl: string | null = null;
      
      // Check global catalog for existing image (before creating item)
      if (!selectedImageFile) {
        const shoppingItem = await getShoppingItemByName(itemName);
        if (shoppingItem?.image_url) {
          imageUrl = shoppingItem.image_url;
        }
      }

      // Determine estimated price: prefer user-entered value, then historical average
      let estimatedPrice: number | null = null;
      const userEnteredPrice = parseFloat(newItemPrice.replace(',', '.'));
      if (!isNaN(userEnteredPrice) && userEnteredPrice > 0) {
        estimatedPrice = userEnteredPrice;
      } else {
        try {
          estimatedPrice = await getItemAveragePrice(userId, itemName);
        } catch {
          // Non-critical - continue without estimated price
        }
      }
      
      // Create item in user's list FIRST (critical - per-user)
      let newItem: GroceryItem;
      try {
        newItem = await createGroceryItem(
          selectedListId,
          itemName,
          newItemQuantity,
          categoryToUse,
          imageUrl,
          estimatedPrice
        );
      } catch (createError) {
        toast.error('לא הצלחתי להוסיף לרשימה שלך', {
          description: createError instanceof Error ? createError.message : 'שגיאה לא ידועה',
          duration: 4000,
        });
        throw createError; // Fail - item not added to user's list
      }
      
      // A hand-picked category is the family's answer for this name: let it
      // replace whatever the shared catalog had (auto-adds only fill blanks).
      if (categoryTouched && categoryToUse !== 'ללא קטגוריה') {
        forceUpdateShoppingItemByName(itemName, { category: categoryToUse }).catch(() => {});
      }

      // Save manually-entered price to history if user typed it in (no prior history)
      if (!isNaN(userEnteredPrice) && userEnteredPrice > 0) {
        recordPrices(userId, [{
          itemName,
          price: userEnteredPrice * newItemQuantity,
          quantity: newItemQuantity,
          unitPrice: userEnteredPrice,
        }]).catch(() => { /* non-critical */ });
      }

      // Step 2: Handle image upload if selected (AFTER item creation succeeded)
      if (selectedImageFile) {
        setUploadingImage(true);
        try {
          const { publicUrl } = await uploadItemImage(selectedImageFile, newItem.id, false);
          
          // Update grocery_items with image
          try {
            const updatedItem = await updateGroceryItem(newItem.id, { image_url: publicUrl });
            newItem = updatedItem; // Update local reference
          } catch {
            // Image uploaded but couldn't update DB - not critical, continue
          }
          
          // Save to global catalog (AFTER item exists in user's list)
          // This is done asynchronously and silently - don't fail if it doesn't work
          upsertShoppingItemImageByName(itemName, publicUrl).catch(() => {
            // Silently fail - catalog save is not critical, item is in user's list
          });
        } catch (imageError) {
          toast.error('נכשל בהעלאת התמונה', {
            description: imageError instanceof Error ? imageError.message : 'שגיאה לא ידועה',
            duration: 3000,
          });
          // Continue - item was created successfully, image upload failure is not critical
        } finally {
          setUploadingImage(false);
        }
      }
      
      // Step 3: Refresh items from DB to ensure consistency
      try {
        const loadedItems = await fetchGroceryItems(selectedListId, userId);
        setItems(loadedItems);
      } catch {
        // Refresh failed - still update state with the item we created
        setItems((prev) => [newItem, ...prev.filter(i => i.id !== newItem.id)]);
      }
      
      // Cleanup form
      setNewItemName('');
      setNewItemCategory('ללא קטגוריה');
      setCategoryTouched(false);
      setCategoryAutoSource(null);
      setNewItemQuantity(1);
      setNewItemPrice('');
      setSelectedImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowSuggestions(false);
      
      // Final success message
      toast.success(t.itemAdded, {
        description: t.itemAddedDescription(newItem.name),
      });
      setShowAddItemDialog(false);
      // New item may not exist in the storefront catalog yet — refresh it
      setCatalogRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error('לא הצלחתי להוסיף לרשימה שלך', {
        description: err instanceof Error ? err.message : 'שגיאה לא ידועה',
        duration: 4000,
      });
    } finally {
      setAddingItem(false);
    }
  };


  const handleSelectSuggestion = async (suggestion: string) => {
    if (!activeUserId) return;
    
    const userId = activeUserId;
    setNewItemName(suggestion);
    setShowSuggestions(false);
    
    // Auto-fill category, image, and price from catalog/history
    try {
      const [foundCategory, shoppingItem, avgPrice] = await Promise.all([
        getItemCategoryByName(suggestion, userId),
        getShoppingItemByName(suggestion),
        getItemAveragePrice(userId, suggestion),
      ]);
      if (foundCategory) {
        setNewItemCategory(foundCategory);
        toast.info(`קטגוריה: ${foundCategory}`, { duration: 1500 });
      }
      if (shoppingItem?.image_url) {
        setImagePreview(shoppingItem.image_url);
      }
      if (avgPrice != null) {
        setNewItemPrice(avgPrice.toFixed(2));
      } else {
        setNewItemPrice('');
      }
    } catch {
      // Non-critical
    }
  };

  // Pasted multi-line / comma text (e.g. a WhatsApp list) becomes many items.
  // Categories: history, then keywords, then one batched AI call for the rest.
  // "2 חלב" / "חלב x2" set the quantity; names are matched onto the family's own items.
  const handleBulkAdd = async (lines: string[]) => {
    if (!selectedListId || !activeUserId) return;
    const listId = selectedListId;
    const userId = activeUserId;
    const familyNames = catalog.map((c) => c.name);
    const qtyByName = new Map<string, number>();
    for (const line of lines) {
      const { name, qty } = splitQuantity(line);
      const resolved = matchFamilyItem(name, familyNames) ?? name;
      qtyByName.set(resolved, (qtyByName.get(resolved) ?? 0) + qty);
    }
    const existing = new Set(items.map((i) => normalizeItemName(i.name)));
    const fresh = Array.from(qtyByName.keys()).filter((n) => !existing.has(normalizeItemName(n)));
    if (fresh.length === 0) {
      toast.info('כל הפריטים כבר ברשימה');
      return;
    }
    setAddingItem(true);
    try {
      const categories = new Map<string, string>();
      await Promise.all(fresh.map(async (n) => {
        const known = await getItemCategoryByName(n, userId);
        const c = known && known !== 'ללא קטגוריה' ? known : guessCategoryByKeywords(n);
        if (c) categories.set(n, c);
      }));
      const missing = fresh.filter((n) => !categories.has(n));
      if (missing.length > 0) {
        const ai = await categorizeWithAI(missing);
        for (const [n, c] of Object.entries(ai)) {
          categories.set(n, c);
          upsertShoppingItemToCatalog(n, c).catch(() => {});
        }
      }
      const prices = await getItemAveragePrices(userId, fresh).catch(() => new Map<string, number>());
      const results = await Promise.allSettled(fresh.map((n) =>
        createGroceryItem(listId, n, qtyByName.get(n) ?? 1, categories.get(n) || 'ללא קטגוריה', null, prices.get(n) ?? null)));
      const added = results.filter((r) => r.status === 'fulfilled').length;
      setItems(await fetchGroceryItems(listId, userId));
      setNewItemName('');
      setShowAddItemDialog(false);
      setCatalogRefreshTrigger((prev) => prev + 1);
      toast.success(`נוספו ${added} פריטים`, { description: fresh.length > added ? `${fresh.length - added} נכשלו` : undefined });
    } finally {
      setAddingItem(false);
    }
  };

  // Changing an item's category from the list fixes it for next time too.
  const handleCategoryChange = async (item: GroceryItem, category: string) => {
    if (category === (item.category || 'ללא קטגוריה')) return;
    setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, category } : i));
    try {
      await updateGroceryItem(item.id, { category });
      forceUpdateShoppingItemByName(item.name, { category }).catch(() => {});
      upsertShoppingItemToCatalog(item.name, category).catch(() => {});
    } catch {
      setItems((prev) => prev.map((i) => i.id === item.id ? item : i));
      toast.error('לא הצלחתי לעדכן קטגוריה');
    }
  };

  // One tap to sort everything still sitting in "ללא קטגוריה".
  const handleAutoCategorize = async () => {
    const pending = items.filter((i) => !i.category || i.category === 'ללא קטגוריה');
    if (pending.length === 0) return;
    setCategorizing(true);
    try {
      const picks = new Map<string, string>();
      for (const i of pending) {
        const c = guessCategoryByKeywords(i.name);
        if (c) picks.set(i.id, c);
      }
      const rest = pending.filter((i) => !picks.has(i.id));
      if (rest.length > 0) {
        const ai = await categorizeWithAI(rest.map((i) => i.name));
        for (const i of rest) if (ai[i.name]) picks.set(i.id, ai[i.name]);
      }
      let n = 0;
      for (const i of pending) {
        const c = picks.get(i.id);
        if (!c) continue;
        try {
          await updateGroceryItem(i.id, { category: c });
          upsertShoppingItemToCatalog(i.name, c).catch(() => {});
          n++;
        } catch { /* keep going */ }
      }
      setItems((prev) => prev.map((i) => picks.has(i.id) ? { ...i, category: picks.get(i.id) } : i));
      toast.success(n > 0 ? `סודרו ${n} פריטים לקטגוריות` : 'לא מצאתי קטגוריה מתאימה');
    } finally {
      setCategorizing(false);
    }
  };

  const handleOpenAddPrice = (item: GroceryItem) => {
    setPriceDialogItem(item);
    setPriceDialogValue(item.estimated_price != null ? item.estimated_price.toFixed(2) : '');
  };

  const handleSavePriceDialog = async () => {
    if (!priceDialogItem || !activeUserId) return;
    const parsed = parseFloat(priceDialogValue.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) {
      toast.error('מחיר לא תקין');
      return;
    }
    try {
      await updateGroceryItem(priceDialogItem.id, { estimated_price: parsed });
      await recordPrices(activeUserId, [{
        itemName: priceDialogItem.name,
        price: parsed * priceDialogItem.quantity,
        quantity: priceDialogItem.quantity,
        unitPrice: parsed,
      }]);
      setItems(prev => prev.map(i => i.id === priceDialogItem.id ? { ...i, estimated_price: parsed } : i));
      toast.success('המחיר נשמר');
      setPriceDialogItem(null);
      setPriceDialogValue('');
    } catch {
      toast.error('לא הצלחתי לשמור את המחיר');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const item = items.find(i => i.id === itemId);
    setDeletingItemId(itemId);
    try {
      await deleteGroceryItem(itemId);
      setItems((prev) => prev.filter(i => i.id !== itemId));
      toast.success(t.itemDeleted, {
        description: item ? t.itemDeletedDescription(item.name) : t.itemDeletedDescription('Item'),
        duration: 5000,
        action: item ? {
          label: 'בטל',
          onClick: async () => {
            try {
              const restored = await createGroceryItem(item.list_id, item.name, item.quantity, item.category || 'ללא קטגוריה', item.image_url ?? null, item.estimated_price ?? null);
              setItems((prev) => [restored, ...prev]);
            } catch {
              toast.error('לא הצלחתי לשחזר את הפריט');
            }
          },
        } : undefined,
      });
    } catch (err) {
      toast.error(t.failedToDeleteItem, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setDeletingItemId(null);
    }
  };

  const toggleItemSelection = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = (filteredItemIds: string[]) => {
    setSelectedItemIds(new Set(filteredItemIds));
  };

  const clearSelection = () => {
    setSelectedItemIds(new Set());
    setSelectionModeActive(false);
  };

  const handleBulkDelete = async () => {
    if (selectedItemIds.size === 0) return;
    setShowBulkDeleteConfirm(false);
    setBulkDeleting(true);
    const idsToDelete = Array.from(selectedItemIds);
    try {
      for (const id of idsToDelete) {
        await deleteGroceryItem(id);
      }
      setItems((prev) => prev.filter((i) => !selectedItemIds.has(i.id)));
      setSelectedItemIds(new Set());
      setSelectionModeActive(false);
      const n = idsToDelete.length;
      toast.success(t.itemsDeleted(n));
    } catch (err) {
      toast.error(t.failedToDeleteItem, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleUpdateItemImage = async (itemId: string, file: File) => {
    // Validate file size (5MB max)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error('הקובץ גדול מדי', {
        description: 'גודל מקסימלי: 5MB',
      });
      return;
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('סוג קובץ לא תקין', {
        description: 'יש לבחור קובץ תמונה בלבד',
      });
      return;
    }

    // Find item to get its name
    const item = items.find(i => i.id === itemId);
    if (!item) {
      toast.error('פריט לא נמצא', { duration: 2000 });
      return;
    }

    setUploadingImageForItem(itemId);
    try {
      const { publicUrl } = await uploadItemImage(file, itemId, true);
      
      // Save to shopping_items catalog (source of truth)
      await upsertShoppingItemImageByName(item.name, publicUrl);
      
      // Update grocery_items to display immediately
      const updatedItem = await updateGroceryItem(itemId, { image_url: publicUrl });
      setItems((prev) => [updatedItem, ...prev.filter(i => i.id !== updatedItem.id)]);
      
      toast.success('תמונה עודכנה בהצלחה', { duration: 2000 });
    } catch (err) {
      toast.error('נכשל בעדכון התמונה', {
        description: err instanceof Error ? err.message : 'שגיאה לא ידועה',
      });
    } finally {
      setUploadingImageForItem(null);
    }
  };

  // Clicking quickly through past lists: only the latest click may fill the view.
  const selectedListRef = useRef<string | null>(null);
  const handleListSelect = (listId: string) => {
    selectedListRef.current = listId;
    const isCurrent = () => selectedListRef.current === listId;
    setViewingPreviousListId(listId);
    setViewingStandalonePurchaseId(null);
    setViewingStandalonePurchase(null);
    setPreviousListMeta(null);
    setPriorCostInput('');
    setPreviousListPurchases([]);
    // Load list meta (title, total_cost) and items for the previous list
    if (activeUserId) {
      getGroceryListById(listId, activeUserId)
        .then(meta => { if (isCurrent()) setPreviousListMeta(meta); })
        .catch(() => { if (isCurrent()) setPreviousListMeta(null); });
      // Load linked purchase records
      fetchPurchaseRecordsByListId(listId, activeUserId)
        .then(records => { if (isCurrent()) setPreviousListPurchases(records); })
        .catch(() => { if (isCurrent()) setPreviousListPurchases([]); });
    }
    setLoadingPreviousItems(true);
    fetchGroceryItems(listId, activeUserId ?? undefined)
      .then(items => {
        if (isCurrent()) setPreviousListItems(items);
      })
      .catch(err => {
        if (!isCurrent()) return;
        toast.error(t.failedToLoadItems, {
          description: err instanceof Error ? err.message : 'Unknown error',
        });
      })
      .finally(() => {
        if (isCurrent()) setLoadingPreviousItems(false);
      });
  };

  // Sync prior list cost input when meta loads
  useEffect(() => {
    if (previousListMeta?.total_cost != null) {
      setPriorCostInput(String(previousListMeta.total_cost));
    } else {
      setPriorCostInput('');
    }
  }, [previousListMeta?.total_cost]);

  const handleSavePriorCost = async () => {
    if (!viewingPreviousListId || !activeUserId) return;
    const parsed = priorCostInput.trim() ? parseFloat(priorCostInput.replace(/,/g, '.')) : null;
    const value = parsed !== null && !Number.isNaN(parsed) ? parsed : null;
    setUpdatingPriorCost(true);
    try {
      const updated = await updateListTotalCost(viewingPreviousListId, activeUserId, value);
      setPreviousListMeta(updated);
      toast.success(t.save);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setUpdatingPriorCost(false);
    }
  };

  const handleClosePreviousList = () => {
    setViewingPreviousListId(null);
    setPreviousListMeta(null);
    setPreviousListItems([]);
    setPriorCostInput('');
    setPreviousListPurchases([]);
    setViewingStandalonePurchaseId(null);
    setViewingStandalonePurchase(null);
  };

  const handleStandaloneSelect = (purchaseId: string) => {
    setViewingStandalonePurchaseId(purchaseId);
    setViewingPreviousListId(null);
    setPreviousListMeta(null);
    setPreviousListItems([]);
    setPriorCostInput('');
    setPreviousListPurchases([]);
    const record = standalonePurchases.find(p => p.id === purchaseId) ?? null;
    setViewingStandalonePurchase(record);
  };

  // Resolve display info (canonical name + image) for purchase items
  useEffect(() => {
    if (!activeUserId) return;
    const allNames: string[] = [];
    if (viewingStandalonePurchase) {
      for (const item of viewingStandalonePurchase.items) {
        if (item.name) allNames.push(item.name);
      }
    }
    for (const rec of previousListPurchases) {
      for (const item of rec.items) {
        if (item.name) allNames.push(item.name);
      }
    }
    if (allNames.length === 0) {
      setPurchaseDisplayInfo(new Map());
      return;
    }
    const unique = [...new Set(allNames)];
    resolveItemDisplayInfo(activeUserId, unique)
      .then(info => setPurchaseDisplayInfo(info))
      .catch(() => setPurchaseDisplayInfo(new Map()));
  }, [activeUserId, viewingStandalonePurchase, previousListPurchases]);

  const handleDeletePreviousList = async () => {
    if (!listToDelete || !activeUserId) {
      toast.error(t.failedToDeleteList, {
        description: 'Cannot delete: missing list or user',
      });
      return;
    }

    setDeletingPreviousList(true);
    try {
      await deleteGroceryList(listToDelete, activeUserId);
      if (viewingPreviousListId === listToDelete) {
        setViewingPreviousListId(null);
        setPreviousListMeta(null);
        setPreviousListItems([]);
        setPreviousListPurchases([]);
      }
      setListToDelete(null);
      setShowDeletePreviousDialog(false);
      setSidebarRefreshTrigger(prev => prev + 1);
      toast.success(t.listDeleted);
    } catch (err) {
      toast.error(t.failedToDeleteList, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setDeletingPreviousList(false);
    }
  };

  const handleDeleteStandalonePurchase = async () => {
    if (!purchaseToDelete || !activeUserId) return;

    setDeletingStandalonePurchase(true);
    try {
      await deletePurchaseRecord(purchaseToDelete, activeUserId);
      if (viewingStandalonePurchaseId === purchaseToDelete) {
        setViewingStandalonePurchaseId(null);
        setViewingStandalonePurchase(null);
      }
      setPurchaseToDelete(null);
      setShowDeletePurchaseDialog(false);
      const records = await fetchStandalonePurchaseRecords(activeUserId);
      setStandalonePurchases(records);
      setSidebarRefreshTrigger(prev => prev + 1);
      toast.success(t.listDeleted);
    } catch (err) {
      toast.error('נכשל במחיקת הקנייה', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setDeletingStandalonePurchase(false);
    }
  };

  const handleMarkListCompleted = async () => {
    if (!selectedListId || !activeUserId) return;

    const costValue = completeListTotalCost.trim() ? parseFloat(completeListTotalCost.replace(/,/g, '.')) : undefined;
    const optionalCost = costValue !== undefined && !Number.isNaN(costValue) ? costValue : undefined;

    setCompletingListId(selectedListId);
    setShowCompleteDialog(false);
    setCompleteListTotalCost('');
    
    try {
      // Mark current list as completed (with optional total cost)
      await markListAsCompleted(selectedListId, activeUserId, optionalCost);
      
      // Create a new empty list with default title
      const defaultTitle = 'רשימה חדשה';
      const newList = await createGroceryList(activeUserId, defaultTitle);
      
      // Remove completed list from active lists and add new list
      const updatedLists = [newList, ...lists.filter(l => l.id !== selectedListId)];
      setLists(updatedLists);
      
      // Always select the new list
      setSelectedListId(newList.id);
      setListTitle(newList.title);
      setItems([]);
      
      // Close any previous list view
      setViewingPreviousListId(null);
      setPreviousListItems([]);
      
      // Refresh sidebar immediately and again after a delay to ensure DB update is complete
      setSidebarRefreshTrigger(prev => prev + 1);
      setTimeout(() => {
        setSidebarRefreshTrigger(prev => prev + 1);
      }, 1000);
      
      toast.success(t.listMarkedCompleted);
    } catch (err) {
      toast.error(t.failedToMarkCompleted, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setCompletingListId(null);
    }
  };

  const handleUpdateListTitle = async () => {
    if (!selectedListId || !listTitle.trim() || !activeUserId) return;

    setUpdatingListTitle(true);
    try {
      const updatedList = await updateGroceryListTitle(selectedListId, listTitle.trim(), activeUserId);
      
      // Update the list in the lists array
      setLists(lists.map(l => l.id === selectedListId ? updatedList : l));
      
      setEditingListTitle(false);
      toast.success('שם הרשימה עודכן בהצלחה');
    } catch (err) {
      toast.error('נכשל בעדכון שם הרשימה', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setUpdatingListTitle(false);
    }
  };

  const handleQuantityChange = async (item: GroceryItem, delta: number) => {
    const newQuantity = Math.max(1, item.quantity + delta);
    if (newQuantity === item.quantity) return;

    setUpdatingItemId(item.id);
    try {
      const updatedItem = await incrementGroceryItemQuantity(item.id, newQuantity - item.quantity);
      setItems((prev) => [updatedItem, ...prev.filter(i => i.id !== updatedItem.id)]);
    } catch (err) {
      toast.error(t.failedToAddItem, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleTogglePurchased = async (item: GroceryItem) => {
    // Optimistic: flip immediately (this is tapped dozens of times per trip),
    // then reconcile with the server row or roll back on failure.
    const itemId = item.id;
    const optimistic = { ...item, purchased: !item.purchased, unavailable: false };
    setItems((prev) => prev.map(i => i.id === itemId ? optimistic : i));
    try {
      const updatedItem = await updateGroceryItem(itemId, { purchased: optimistic.purchased, unavailable: false });
      setItems((prev) => prev.map(i => i.id === itemId ? updatedItem : i));
    } catch (err) {
      setItems((prev) => prev.map(i => i.id === itemId ? item : i));
      toast.error('נכשל בעדכון סטטוס הפריט', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  };

  const handleToggleUnavailable = async (item: GroceryItem) => {
    const itemId = item.id;
    setUpdatingItemId(itemId);
    try {
      const newUnavailable = !item.unavailable;
      const updatedItem = await updateGroceryItem(itemId, {
        unavailable: newUnavailable,
        purchased: false,
      });
      setItems((prev) => [updatedItem, ...prev.filter(i => i.id !== updatedItem.id)]);
    } catch (err) {
      toast.error('נכשל בעדכון סטטוס הפריט', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setUpdatingItemId(null);
    }
  };

  // Sync uiMode with the selected list's persisted status (so a list marked
  // ready on one device opens in shopping mode on the other).
  useEffect(() => {
    if (!selectedListId) {
      setUiMode('build');
      return;
    }
    const list = lists.find((l) => l.id === selectedListId);
    setUiMode(list?.status === 'ready' ? 'shop' : 'build');
  }, [selectedListId, lists]);

  const handleMarkReady = async () => {
    if (!selectedListId || !activeUserId) return;
    try {
      const updated = await updateListStatus(selectedListId, activeUserId, 'ready');
      setLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      setCartOpen(false);
      setUiMode('shop');
      toast.success(t.listMarkedReady);
    } catch (err) {
      toast.error('לא הצלחתי לסמן את הרשימה כמוכנה', {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  };

  // Regular items (bought 3+ times) missing from the list, for the pre-shopping check.
  const likelyForgotten = (): ItemSuggestion[] => {
    if (!historySuggestions || !activeUserId) return [];
    const skip = getDismissed(activeUserId, selectedListId);
    for (const i of items) skip.add(normalizeItemName(i.name));
    return [...historySuggestions.due, ...historySuggestions.staple]
      .filter((s) => s.timesBought >= 3 && !skip.has(normalizeItemName(s.name)))
      .sort((a, b) => b.timesBought - a.timesBought)
      .slice(0, 8);
  };

  const cheapestChain = marketBanner?.recommendations
    .filter((r) => !r.isLowCoverage)
    .sort((a, b) => a.totalBasketCost - b.totalBasketCost)[0] ?? null;

  const handleReadyClick = () => {
    if (likelyForgotten().length || cheapestChain || cartEstimatedTotal > 0) setShowReadyCheck(true);
    else handleMarkReady();
  };

  const handleBackToEdit = async () => {
    if (!selectedListId || !activeUserId) return;
    setUiMode('build');
    try {
      const updated = await updateListStatus(selectedListId, activeUserId, 'building');
      setLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      toast.info(t.listBackToBuilding);
    } catch (err) {
      console.error('Failed to set list back to building:', err);
    }
  };

  // --- Storefront catalog handlers ---

  const suggestionToEntry = (s: ItemSuggestion): CatalogEntry =>
    catalog.find((c) => normalizeItemName(c.name) === normalizeItemName(s.name)) ?? {
      name: s.name, image_url: null, category: s.category, avgPrice: null,
      cheapestChain: null, cheapestPrice: null, frequency: s.timesBought,
    };

  const handleAddSuggestion = (s: ItemSuggestion) => handleAddFromCatalog(suggestionToEntry(s), s.typicalQty);

  const handleAddAllSuggestions = async (list: ItemSuggestion[]) => {
    for (const s of list) await handleAddFromCatalog(suggestionToEntry(s), s.typicalQty);
  };

  const handleDismissSuggestion = (s: ItemSuggestion) => {
    if (!selectedListId || !activeUserId) return;
    const userId = activeUserId;
    dismissForList(selectedListId, s.name);
    setDismissVersion((v) => v + 1);
    toast(`${s.name} הוסתר מהרשימה הזו`, {
      duration: 5000,
      action: {
        label: 'אל תציע יותר',
        onClick: () => { dismissForever(userId, s.name); setDismissVersion((v) => v + 1); },
      },
    });
  };

  const handleAddFromCatalog = async (entry: CatalogEntry, qty = 1) => {
    if (!selectedListId || !activeUserId) return;
    const norm = normalizeItemName(entry.name);
    const existing = items.find((i) => normalizeItemName(i.name) === norm);
    if (existing) {
      await handleCatalogQuantityChange(existing, existing.quantity + qty);
      return;
    }
    setBusyCatalogNames((prev) => new Set(prev).add(norm));
    try {
      const newItem = await createGroceryItem(
        selectedListId,
        entry.name,
        qty,
        entry.category || 'ללא קטגוריה',
        entry.image_url,
        entry.avgPrice
      );
      setItems((prev) => [newItem, ...prev]);
      toast.success(t.itemAdded, {
        description: t.itemAddedDescription(newItem.name),
        duration: 1500,
      });
    } catch (err) {
      toast.error(t.failedToAddItem, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBusyCatalogNames((prev) => {
        const next = new Set(prev);
        next.delete(norm);
        return next;
      });
    }
  };

  const handleCatalogQuantityChange = async (item: GroceryItem, newQuantity: number) => {
    const target = Math.max(1, newQuantity);
    if (target === item.quantity) return;
    const norm = normalizeItemName(item.name);
    setBusyCatalogNames((prev) => new Set(prev).add(norm));
    try {
      const updatedItem = await incrementGroceryItemQuantity(item.id, target - item.quantity);
      setItems((prev) => [updatedItem, ...prev.filter((i) => i.id !== updatedItem.id)]);
    } catch (err) {
      toast.error(t.failedToAddItem, {
        description: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setBusyCatalogNames((prev) => {
        const next = new Set(prev);
        next.delete(norm);
        return next;
      });
    }
  };

  const handleCatalogRemove = async (item: GroceryItem) => {
    const norm = normalizeItemName(item.name);
    setBusyCatalogNames((prev) => new Set(prev).add(norm));
    try {
      await handleDeleteItem(item.id);
    } finally {
      setBusyCatalogNames((prev) => {
        const next = new Set(prev);
        next.delete(norm);
        return next;
      });
    }
  };

  const handleOpenAddItemDialog = (prefillName?: string) => {
    if (prefillName) setNewItemName(prefillName);
    setShowAddItemDialog(true);
  };

  // Derived storefront values
  const inListByName = new Map<string, GroceryItem>();
  for (const item of items) {
    inListByName.set(normalizeItemName(item.name), item);
  }
  const categoryCounts = new Map<string, number>();
  for (const entry of catalog) {
    categoryCounts.set(entry.category, (categoryCounts.get(entry.category) ?? 0) + 1);
  }
  const mostOrderedCount = catalog.filter((e) => e.frequency >= MOST_ORDERED_MIN_FREQUENCY).length;
  const normalizedCatalogSearch = catalogSearch.trim().toLowerCase();
  const filteredCatalog = catalog.filter((entry) => {
    if (categoryFilter === MOST_ORDERED) {
      if (entry.frequency < MOST_ORDERED_MIN_FREQUENCY) return false;
    } else if (categoryFilter && entry.category !== categoryFilter) {
      return false;
    }
    if (normalizedCatalogSearch && !entry.name.toLowerCase().includes(normalizedCatalogSearch)) return false;
    return true;
  })
  // catalog is already sorted by frequency desc; cap the most-ordered view
  .slice(0, categoryFilter === MOST_ORDERED ? 30 : undefined);
  // Effective unit price: stored price wins, else fall back to historical average.
  const effectiveUnitPrice = (item: GroceryItem): number | null => {
    if (item.estimated_price != null && item.estimated_price > 0) return item.estimated_price;
    const avg = listAvgPrices.get(item.name);
    return avg != null && avg > 0 ? avg : null;
  };
  const cartEstimatedTotal = Math.round(
    items.reduce((sum, item) => {
      const p = effectiveUnitPrice(item);
      return sum + (p ?? 0) * item.quantity;
    }, 0) * 100
  ) / 100;
  const cartPricedCount = items.filter((item) => effectiveUnitPrice(item) != null).length;

  // Reusable prior list Card content (desktop inline + mobile drawer)
  const previousListCardContent = (
    <Card className="shadow-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <CardHeader>
        <div className="flex items-center justify-between [dir=rtl]:flex-row-reverse">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-50 text-right">
            {t.previousList}
          </CardTitle>
          <div className="flex gap-2 [dir=rtl]:flex-row-reverse">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setListToDelete(viewingPreviousListId);
                setShowDeletePreviousDialog(true);
              }}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              <Trash2 className="h-4 w-4 me-2" />
              {t.deletePreviousList}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClosePreviousList}
            >
              <X className="h-4 w-4 me-2" />
              {t.closePreviousList}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Total cost row for prior list */}
        <div className="flex flex-wrap items-center gap-2 mb-4 pb-3 border-b border-slate-200 dark:border-slate-700 [dir=rtl]:flex-row-reverse">
          {previousListMeta?.total_cost != null && (
            <span className="text-sm text-slate-600 dark:text-slate-400">
              {t.totalCost}: {Number(previousListMeta.total_cost).toFixed(1)} ₪
            </span>
          )}
          <div className="flex items-center gap-2 [dir=rtl]:flex-row-reverse flex-1 min-w-0">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              placeholder={t.totalCost}
              value={priorCostInput}
              onChange={(e) => setPriorCostInput(e.target.value)}
              className="w-24 text-right"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleSavePriorCost}
              disabled={updatingPriorCost}
            >
              {updatingPriorCost ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin me-1" />
                  {t.save}
                </>
              ) : (
                previousListMeta?.total_cost != null ? t.editCost : t.addCost
              )}
            </Button>
          </div>
        </div>

        {/* Import receipt button + purchase records */}
        <div className="mb-4 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between mb-2 [dir=rtl]:flex-row-reverse">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t.purchaseRecords}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                // Load completed lists for the dropdown
                if (activeUserId) {
                  fetchGroceryListsWithItemCount(activeUserId, true)
                    .then(all => setCompletedListsForDropdown(all.filter(l => l.completed_at)))
                    .catch(() => setCompletedListsForDropdown([]));
                }
                setShowImportReceipt(true);
              }}
              className="text-emerald-600 hover:text-emerald-700"
            >
              <Receipt className="h-4 w-4 me-1" />
              {t.importReceipt}
            </Button>
          </div>
          {previousListPurchases.length > 0 ? (
            <div className="space-y-2">
              {previousListPurchases.map(record => (
                <div key={record.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-right">
                  <div className="flex items-center justify-between [dir=rtl]:flex-row-reverse">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {record.store_name ? t.purchaseRecordFrom(record.store_name) : t.importPurchase}
                    </span>
                    <span className="text-xs text-slate-500">
                      {record.purchase_date ? new Date(record.purchase_date).toLocaleDateString('he-IL') : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 dark:text-slate-400 [dir=rtl]:flex-row-reverse">
                    <span>{t.purchaseRecordItems(record.items.length)}</span>
                    {record.total_amount != null && (
                      <span className="font-medium">{Number(record.total_amount).toFixed(1)} ₪</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500 text-right">{t.noPurchaseRecords}</p>
          )}
        </div>

        {loadingPreviousItems ? (
          <div className="flex items-center justify-center py-8 text-slate-600 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin me-2 text-emerald-600 dark:text-emerald-400" />
            <span>{t.loadingItems}</span>
          </div>
        ) : previousListItems.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-slate-400">
            <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-50 text-slate-400 dark:text-slate-500" />
            <p className="font-medium mb-1 text-slate-600 dark:text-slate-300">{t.noItems}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {previousListItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 p-4 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/30 [dir=rtl]:flex-row-reverse opacity-75"
              >
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  className="w-5 h-5 rounded border-slate-300 text-emerald-600 cursor-not-allowed opacity-50"
                />
                <div className="w-16 h-16 rounded bg-slate-200 dark:bg-slate-700 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ShoppingCart className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 text-right min-w-0">
                  <div className="font-medium text-slate-700 dark:text-slate-200 line-through">
                    {item.name}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {item.category || 'ללא קטגוריה'}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400 w-8 text-center">
                    {item.quantity}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );

  // Standalone purchase detail card (when viewing a standalone purchase from sidebar)
  const standalonePurchaseCardContent = viewingStandalonePurchase && (
    <Card className="shadow-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <CardHeader>
        <div className="flex items-center justify-between [dir=rtl]:flex-row-reverse">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-50 text-right">
            {viewingStandalonePurchase.store_name || t.importPurchase}
          </CardTitle>
          <div className="flex gap-2 [dir=rtl]:flex-row-reverse">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPurchaseToDelete(viewingStandalonePurchaseId);
                setShowDeletePurchaseDialog(true);
              }}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              <Trash2 className="h-4 w-4 me-2" />
              {t.deleteStandalonePurchase}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleClosePreviousList}>
              <X className="h-4 w-4 me-2" />
              {t.closePreviousList}
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400 [dir=rtl]:flex-row-reverse">
          {viewingStandalonePurchase.purchase_date && (
            <span>{new Date(viewingStandalonePurchase.purchase_date).toLocaleDateString('he-IL')}</span>
          )}
          {viewingStandalonePurchase.total_amount != null && (
            <span className="font-medium">{Number(viewingStandalonePurchase.total_amount).toFixed(1)} ₪</span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {viewingStandalonePurchase.items.map((item) => {
            const displayInfo = purchaseDisplayInfo.get(item.name);
            const displayName = displayInfo?.canonicalName || item.name;
            const displayImage = displayInfo?.imageUrl || null;
            const isAlias = displayInfo && displayInfo.canonicalName !== item.name;
            return (
              <li
                key={item.id}
                className="flex items-center gap-3 p-4 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/30 [dir=rtl]:flex-row-reverse opacity-90"
              >
                <div className="w-16 h-16 rounded bg-slate-200 dark:bg-slate-700 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {displayImage ? (
                    <img src={displayImage} alt={displayName} className="w-full h-full object-cover" />
                  ) : (
                    <ShoppingCart className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 text-right min-w-0">
                  <div className="font-medium text-slate-700 dark:text-slate-200">{displayName}</div>
                  {isAlias && (
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{t.settingsOriginalName} {item.name}</div>
                  )}
                  <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {item.total_price != null ? `${Number(item.total_price).toFixed(2)} ₪` : ''}
                  </div>
                </div>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400 w-8 text-center">
                  {item.quantity}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen flex bg-white dark:bg-slate-950">
      {/* Sidebar */}
      <Sidebar
        activeUserId={activeUserId}
        onUserChange={setActiveUserId}
        selectedListId={viewingPreviousListId}
        onListSelect={handleListSelect}
        refreshTrigger={sidebarRefreshTrigger}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onImportReceipt={() => {
          if (activeUserId) {
            fetchGroceryListsWithItemCount(activeUserId, true)
              .then(all => setCompletedListsForDropdown(all.filter(l => l.completed_at)))
              .catch(() => setCompletedListsForDropdown([]));
          }
          setImportUnlinked(true);
          setShowImportReceipt(true);
        }}
        onListTitleUpdate={async (listId: string, newTitle: string) => {
          if (!activeUserId) return;
          try {
            await updateGroceryListTitle(listId, newTitle, activeUserId);
            // Refresh sidebar to show updated title
            setSidebarRefreshTrigger(prev => prev + 1);
            toast.success('שם הרשימה עודכן בהצלחה');
          } catch (err) {
            toast.error('נכשל בעדכון שם הרשימה', {
              description: err instanceof Error ? err.message : 'Unknown error',
            });
            throw err; // Re-throw to let Sidebar handle it
          }
        }}
        onListDuplicated={async (newListId: string, itemCount: number) => {
          if (!activeUserId) return;
          try {
            toast.info('נוצרה רשימה חדשה');
            setSidebarRefreshTrigger(prev => prev + 1);
            const updatedLists = await fetchGroceryLists(activeUserId);
            const newList = updatedLists.find(l => l.id === newListId);
            if (newList) {
              setLists(updatedLists);
              setListTitle(newList.title);
            }
            if (itemCount > 0) toast.info(`הועתקו ${itemCount} פריטים`);
            setSelectedListId(newListId);
            setViewingPreviousListId(null);
            setPreviousListItems([]);
            setViewingStandalonePurchaseId(null);
            setViewingStandalonePurchase(null);
            toast.success('הרשימה שוכפלה בהצלחה');
          } catch (err) {
            toast.error('נכשל בשכפול הרשימה', { description: err instanceof Error ? err.message : 'Unknown error' });
          }
        }}
        standalonePurchases={standalonePurchases}
        viewingStandaloneId={viewingStandalonePurchaseId}
        onStandaloneSelect={handleStandaloneSelect}
        onStandaloneDuplicated={async (newListId: string, itemCount: number) => {
          if (!activeUserId) return;
          try {
            toast.info('נוצרה רשימה חדשה');
            setSidebarRefreshTrigger(prev => prev + 1);
            const updatedLists = await fetchGroceryLists(activeUserId);
            const newList = updatedLists.find(l => l.id === newListId);
            if (newList) {
              setLists(updatedLists);
              setListTitle(newList.title);
            }
            if (itemCount > 0) toast.info(`הועתקו ${itemCount} פריטים`);
            setSelectedListId(newListId);
            setViewingPreviousListId(null);
            setPreviousListItems([]);
            setViewingStandalonePurchaseId(null);
            setViewingStandalonePurchase(null);
            toast.success('הקנייה שוכפלה לרשימה בהצלחה');
          } catch (err) {
            toast.error('נכשל בשכפול הקנייה', { description: err instanceof Error ? err.message : 'Unknown error' });
          }
        }}
      />

      {/* Main Content — app shell: a height-constrained flex column so the top
          bar and storefront sub-header stay fixed and only the product grid /
          cart scroll. min-w-0 lets it shrink below content width on phones. */}
      <div className="flex-1 min-w-0 relative h-[100dvh] flex flex-col overflow-hidden bg-gradient-to-br from-slate-50 to-blue-50/30 dark:from-slate-950 dark:to-slate-900">
        {/* Top Bar */}
        <div className="shrink-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/50 dark:border-slate-800/50 relative">
          {/* Mobile Hamburger Toggle Button - absolute positioning יחסית ל-top bar, מצד ימין למעלה */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="absolute top-3 right-3 md:hidden z-[100] flex-shrink-0 rounded-lg border-2 border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-lg hover:bg-slate-50 dark:hover:bg-slate-700 p-2 [dir=rtl]:right-auto [dir=rtl]:left-3"
            title="רשימות קודמות"
          >
            <Menu className="h-6 w-6 text-slate-700 dark:text-slate-200" />
          </Button>
          
          <div className="container mx-auto px-3 sm:px-4 md:px-6 py-3 sm:py-4">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              {/* Right side - Title (hidden on phones: the user selector already
                  identifies the user, and header height matters on small screens) */}
              <div className="flex-1 min-w-0">
                <div className="hidden md:block text-right">
                  <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-50">
                    רשימות קניות
                  </h1>
                  {activeUserName && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      משתמש: {activeUserName}
                    </p>
                  )}
                </div>
              </div>
              
              {/* Left side - User Selector (visible on all screen sizes) */}
              <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                <div className="flex flex-shrink-0 items-center">
                {loadingUsers ? (
                  <div className="flex items-center gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                  </div>
                ) : users.length === 0 ? (
                  <div className="px-2 sm:px-3 py-1.5 sm:py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    אין משתמשים
                  </div>
                ) : users.length > 0 ? (
                  <Select
                    value={users.some((u) => u.id === activeUserId) ? activeUserId ?? '' : users[0].id}
                    onValueChange={(userId) => {
                      setActiveUserId(userId);
                      localStorage.setItem('active_user_id', userId);
                    }}
                  >
                    <SelectTrigger className="flex items-center gap-1.5 sm:gap-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-3 py-1.5 sm:py-2 text-sm shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors [dir=rtl]:flex-row-reverse w-auto min-w-[100px] sm:min-w-[120px] md:min-w-[160px]">
                      <User className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                      <div className="flex flex-col items-start [dir=rtl]:items-end min-w-0">
                        <span className="text-xs text-slate-500 dark:text-slate-400 leading-none hidden sm:block">משתמש</span>
                        <SelectValue className="text-sm font-medium text-slate-900 dark:text-slate-50 leading-tight" />
                      </div>
                      <ChevronDown className="h-3 w-3 sm:h-4 sm:w-4 text-slate-500 dark:text-slate-400 flex-shrink-0 [dir=rtl]:mr-auto [dir=ltr]:ml-auto" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[200] min-w-[200px]" sideOffset={4}>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                </div>
                {/* Settings gear icon - links to /settings page */}
                {activeUserId && (
                  <a
                    href={`/settings?userId=${activeUserId}`}
                    className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                    title={t.itemMatchSettings}
                  >
                    <Settings2 className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <main className={`relative z-0 flex-1 min-h-0 flex flex-col overflow-hidden`}>
          {activeUserId && selectedListId ? (
            <>
            {uiMode === 'shop' && (
              <ShoppingView
                userId={activeUserId}
                listId={selectedListId}
                items={items}
                listTitle={listTitle}
                listAvgPrices={listAvgPrices}
                marketBanner={marketBanner}
                priceRefreshing={priceRefreshing}
                onRefreshPrices={handleRefreshPrices}
                updatingItemId={updatingItemId}
                onToggleCollected={handleTogglePurchased}
                onToggleUnavailable={handleToggleUnavailable}
                onDeleteItem={handleDeleteItem}
                onDeleteAll={() => {
                  setSelectedItemIds(new Set(items.map((i) => i.id)));
                  setShowBulkDeleteConfirm(true);
                }}
                deletingItemId={deletingItemId}
                bulkDeleting={bulkDeleting}
                onAddItem={() => handleOpenAddItemDialog()}
                onFinish={() => { setCompleteListTotalCost(''); setShowCompleteDialog(true); }}
                onBackToEdit={handleBackToEdit}
              />
            )}
            {/* Build layout stays mounted but hidden in shop mode so its
                portal-based dialogs (add item, complete list) keep working */}
            <div className={`flex-1 min-h-0 w-full max-w-7xl mx-auto px-3 sm:px-4 md:px-6 ${uiMode === 'shop' ? 'hidden' : 'flex flex-col'}`}>
              {/* Storefront sub-header — fixed: search + new item + category bar */}
              <div className="shrink-0 pt-3 sm:pt-4 pb-2 space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400 pointer-events-none" />
                    <Input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder={t.searchCatalog}
                      className="w-full h-11 rounded-full ps-9 text-right bg-white dark:bg-slate-800 shadow-sm"
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => handleOpenAddItemDialog()}
                    className="h-11 rounded-full flex-shrink-0"
                  >
                    <Plus className="h-4 w-4 me-1" />
                    {t.newItemCard}
                  </Button>
                </div>
                <CategoryBar selected={categoryFilter} counts={categoryCounts} mostOrderedCount={mostOrderedCount} onSelect={setCategoryFilter} />
              </div>

              {/* Content row: scrollable product grid + desktop cart column */}
              <div className="flex-1 min-h-0 flex gap-6">
                {/* Product grid pane (the only thing that scrolls on desktop) */}
                <div className="flex-1 min-w-0 overflow-y-auto pb-28 lg:pb-6">
                  {/* Previous list / standalone purchase view (desktop) */}
                  {(viewingPreviousListId || viewingStandalonePurchaseId) && (
                    <div className="hidden md:block mb-4">
                      {viewingPreviousListId ? previousListCardContent : standalonePurchaseCardContent}
                    </div>
                  )}
                  {!catalogSearch.trim() && !categoryFilter && historySuggestions && (() => {
                    void dismissVersion;
                    const onList = activeUserId ? getDismissed(activeUserId, selectedListId) : new Set<string>();
                    for (const i of items) onList.add(normalizeItemName(i.name));
                    const visible = {
                      due: historySuggestions.due.filter((x) => !onList.has(normalizeItemName(x.name))),
                      staple: historySuggestions.staple.filter((x) => !onList.has(normalizeItemName(x.name))),
                      forgotten: historySuggestions.forgotten.filter((x) => !onList.has(normalizeItemName(x.name))),
                    };
                    return (
                      <div className="mb-4">
                        <SuggestionsRail
                          suggestions={visible}
                          busyNames={busyCatalogNames}
                          onAdd={handleAddSuggestion}
                          onAddAll={handleAddAllSuggestions}
                          onDismiss={handleDismissSuggestion}
                        />
                      </div>
                    );
                  })()}
                  {loadingCatalog && catalog.length === 0 ? (
                    <div className="flex items-center justify-center py-16 text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin me-2 text-emerald-600 dark:text-emerald-400" />
                      <span>{t.loadingItems}</span>
                    </div>
                  ) : (
                    <ProductGrid
                      entries={filteredCatalog}
                      inListByName={inListByName}
                      searchTerm={catalogSearch}
                      busyNames={busyCatalogNames}
                      onAdd={handleAddFromCatalog}
                      onQuantityChange={handleCatalogQuantityChange}
                      onRemove={handleCatalogRemove}
                      onAddNewItem={(name) => handleOpenAddItemDialog(name)}
                    />
                  )}
                </div>

                {/* Mobile dim overlay — must be a sibling of the cart sheet inside
                    the same stacking context (<main> is `relative z-0`), otherwise
                    it paints above the sheet and swallows touch scrolling */}
                {cartOpen && (
                  <div
                    className="lg:hidden fixed inset-0 z-40 bg-black/40"
                    onClick={() => setCartOpen(false)}
                    aria-hidden
                  />
                )}

                {/* Cart panel: desktop scrolling column / mobile bottom sheet */}
                <div
                  className={`fixed inset-x-0 bottom-0 z-50 flex flex-col max-h-[85dvh] rounded-t-2xl bg-slate-50 dark:bg-slate-950 shadow-2xl transition-transform duration-300 ${cartOpen ? 'translate-y-0' : 'translate-y-full'} lg:static lg:z-0 lg:flex lg:w-[380px] lg:shrink-0 lg:max-h-none lg:h-full lg:translate-y-0 lg:rounded-xl lg:shadow-none lg:bg-transparent lg:dark:bg-transparent`}
                >
                {/* Mobile-only cart header with close button */}
                <div className="lg:hidden shrink-0 flex items-center justify-between bg-slate-50 dark:bg-slate-950 px-4 py-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t.myCart}</span>
                  <button
                    onClick={() => setCartOpen(false)}
                    aria-label={t.cancel}
                    className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5 text-slate-500" />
                  </button>
                </div>
                <div
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 lg:p-0 lg:pb-6 space-y-6"
                  style={{ WebkitOverflowScrolling: 'touch' }}
                >
                {/* Add New Item Dialog (opened from storefront "new item" button) */}
                <Dialog open={showAddItemDialog} onOpenChange={setShowAddItemDialog}>
                  <DialogContent className="max-h-[90dvh] overflow-y-auto" dir="rtl">
                    <DialogHeader>
                      <DialogTitle className="text-right">{t.addNewItem}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleAddItem} className="space-y-3 sm:space-y-4">
                      {/* Item Name with Autocomplete */}
                      <div className="relative">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-2 block text-right">
                          {t.itemName}
                        </label>
                        <Input
                          ref={newItemNameInputRef}
                          type="text"
                          value={newItemName}
                          onChange={(e) => setNewItemName(e.target.value)}
                          onPaste={(e) => {
                            const names = parseBulkItems(e.clipboardData.getData('text'));
                            if (names.length > 1) {
                              e.preventDefault();
                              handleBulkAdd(names);
                            }
                          }}
                          onFocus={() => {
                            if (newItemName.trim().length > 0 && filteredSuggestions.length > 0) {
                              setShowSuggestions(true);
                            }
                          }}
                          onBlur={() => {
                            // Delay to allow click on suggestion
                            setTimeout(() => setShowSuggestions(false), 200);
                          }}
                          placeholder={t.itemName}
                          className="w-full text-right"
                          disabled={addingItem}
                        />
                        {showSuggestions && filteredSuggestions.length > 0 && (
                          <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                            {filteredSuggestions.map((suggestion, index) => (
                              <button
                                key={index}
                                type="button"
                                onClick={() => handleSelectSuggestion(suggestion)}
                                className="w-full text-right px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors first:rounded-t-lg last:rounded-b-lg"
                              >
                                <span className="text-slate-700 dark:text-slate-200">{suggestion}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Category */}
                      <div>
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-2 block text-right">
                          קטגוריה
                          {categoryAutoSource && (
                            <span className="ms-2 text-xs font-normal text-blue-600 dark:text-blue-400">✨ {categoryAutoSource}</span>
                          )}
                        </label>
                        <Select 
                          value={newItemCategory} 
                          onValueChange={(v) => { setNewItemCategory(v); setCategoryTouched(true); setCategoryAutoSource(null); }}
                          disabled={addingItem}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue className="text-right" />
                          </SelectTrigger>
                          <SelectContent side="bottom">
                            {CATEGORIES.map((cat) => (
                              <SelectItem key={cat} value={cat} className="text-right">
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Quantity */}
                      <div>
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-2 block text-right">
                          כמות
                        </label>
                        <div className="flex items-center gap-2 justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setNewItemQuantity(q => Math.max(1, q - 1))}
                            disabled={newItemQuantity <= 1 || addingItem}
                            className="h-9 w-9 p-0"
                          >
                            <Minus className="h-4 w-4" />
                          </Button>
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-200 w-8 text-center">
                            {newItemQuantity}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setNewItemQuantity(q => q + 1)}
                            disabled={addingItem}
                            className="h-9 w-9 p-0"
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Unit Price */}
                      <div>
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-2 block text-right">
                          מחיר ליחידה (₪)
                          {newItemPrice ? (
                            <span className="mr-2 text-xs font-normal text-emerald-600 dark:text-emerald-400">
                              · מהיסטוריה
                            </span>
                          ) : (
                            <span className="mr-2 text-xs font-normal text-slate-400 dark:text-slate-500">
                              · אופציונלי
                            </span>
                          )}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newItemPrice}
                          onChange={(e) => setNewItemPrice(e.target.value)}
                          placeholder="0.00"
                          className="w-full text-right"
                          disabled={addingItem}
                          dir="ltr"
                        />
                      </div>

                      {/* Image */}
                      <div>
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 sm:mb-2 block text-right">
                          תמונה (אופציונלי)
                        </label>
                        <div className="space-y-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0] ?? null;
                              if (file) {
                                // Validate file size (5MB max)
                                const maxSize = 5 * 1024 * 1024; // 5MB in bytes
                                if (file.size > maxSize) {
                                  toast.error('הקובץ גדול מדי', {
                                    description: 'גודל מקסימלי: 5MB',
                                  });
                                  if (fileInputRef.current) fileInputRef.current.value = '';
                                  return;
                                }
                                
                                // Validate file type
                                if (!file.type.startsWith('image/')) {
                                  toast.error('סוג קובץ לא תקין', {
                                    description: 'יש לבחור קובץ תמונה בלבד',
                                  });
                                  if (fileInputRef.current) fileInputRef.current.value = '';
                                  return;
                                }
                                
                                setSelectedImageFile(file);
                                // Create preview
                                const reader = new FileReader();
                                reader.onloadend = () => {
                                  setImagePreview(reader.result as string);
                                };
                                reader.readAsDataURL(file);
                              } else {
                                setSelectedImageFile(null);
                                setImagePreview(null);
                              }
                              // Reset input value to allow selecting the same file again
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            disabled={addingItem || uploadingImage}
                            className="w-full text-sm"
                          />
                          {imagePreview && (
                            <div className="relative inline-block">
                              <img
                                src={imagePreview}
                                alt="Preview"
                                className="w-24 h-24 object-cover rounded border border-slate-200 dark:border-slate-700"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedImageFile(null);
                                  setImagePreview(null);
                                }}
                                disabled={addingItem || uploadingImage}
                                className="absolute top-0 right-0 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600 disabled:opacity-50"
                                title="הסר תמונה"
                              >
                                ×
                              </button>
                            </div>
                          )}
                          {uploadingImage && (
                            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>מעלה תמונה...</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Add Button */}
                      <Button
                        type="submit"
                        disabled={addingItem || uploadingImage || !newItemName.trim()}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        {addingItem ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin me-2" />
                            {t.adding}
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4 me-2" />
                            {t.add}
                          </>
                        )}
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>

                {/* My List */}
                <Card className="shadow-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 [dir=rtl]:flex-row-reverse mb-3 sm:mb-4">
                      <div className="flex-1 flex items-center gap-2 [dir=rtl]:flex-row-reverse min-w-0">
                        <CardTitle className="text-base sm:text-lg text-slate-900 dark:text-slate-50 text-right flex-shrink-0">
                          {t.myList}
                        </CardTitle>
                        {editingListTitle ? (
                          <div className="flex items-center gap-2 flex-1 [dir=rtl]:flex-row-reverse min-w-0">
                            <Input
                              value={listTitle}
                              onChange={(e) => setListTitle(e.target.value)}
                              onBlur={handleUpdateListTitle}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleUpdateListTitle();
                                } else if (e.key === 'Escape') {
                                  setEditingListTitle(false);
                                  const selectedList = lists.find(l => l.id === selectedListId);
                                  if (selectedList) {
                                    setListTitle(selectedList.title);
                                  }
                                }
                              }}
                              className="text-right flex-1"
                              disabled={updatingListTitle}
                              autoFocus
                            />
                            {updatingListTitle && (
                              <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                            )}
                          </div>
                        ) : (
                          <div 
                            className="flex-1 text-right text-slate-600 dark:text-slate-400 cursor-pointer hover:text-slate-900 dark:hover:text-slate-200 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 truncate min-w-0"
                            onClick={() => setEditingListTitle(true)}
                            title="לחץ לעריכת שם הרשימה"
                          >
                            {listTitle || 'רשימה ללא שם'}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 [dir=rtl]:flex-row-reverse">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (activeUserId) {
                              fetchGroceryListsWithItemCount(activeUserId, true)
                                .then(all => setCompletedListsForDropdown(all.filter(l => l.completed_at)))
                                .catch(() => setCompletedListsForDropdown([]));
                            }
                            setShowImportReceipt(true);
                          }}
                          className="text-emerald-600 hover:text-emerald-700"
                          title={t.importReceipt}
                        >
                          <Receipt className="h-4 w-4 sm:me-1" />
                          <span className="hidden sm:inline">{t.importReceipt}</span>
                        </Button>
                        <Button
                          onClick={handleReadyClick}
                          className="bg-blue-600 hover:bg-blue-700 text-white [dir=rtl]:flex-row-reverse"
                          size="sm"
                          title={t.readyForShopping}
                        >
                          <ShoppingCart className="h-4 w-4 sm:me-1" />
                          <span className="hidden sm:inline">{t.readyForShopping}</span>
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {loadingItems ? (
                      <div className="flex items-center justify-center py-8 text-slate-600 dark:text-slate-400">
                        <Loader2 className="h-5 w-5 animate-spin me-2 text-emerald-600 dark:text-emerald-400" />
                        <span>{t.loadingItems}</span>
                      </div>
                    ) : items.length === 0 ? (
                      <Card className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                        <CardContent className="text-center py-12 [dir=rtl]:text-right">
                          <ShoppingCart className="h-16 w-16 mx-auto mb-4 opacity-50 text-slate-400 dark:text-slate-500" />
                          <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-2">
                            הרשימה ריקה
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
                            הוסף פריטים כדי להתחיל
                          </p>
                          <div className="flex flex-col sm:flex-row gap-3 justify-center [dir=rtl]:flex-row-reverse">
                            <Button
                              onClick={() => { setCartOpen(false); handleOpenAddItemDialog(); }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <Plus className="h-4 w-4 me-2" />
                              הוסף פריט
                            </Button>
                            <Button
                              onClick={() => {
                                setShowAssistant(true);
                              }}
                              variant="outline"
                              className="border-slate-300 dark:border-slate-600"
                            >
                              <Bot className="h-4 w-4 me-2" />
                              שאל את העוזר
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ) : (() => {
                      // Filter items by search query
                      const normalizedQuery = searchQuery.trim().toLowerCase();
                      const filteredItems = items.filter(item => {
                        if (!normalizedQuery) return true;
                        const normalizedName = item.name.trim().toLowerCase();
                        return normalizedName.includes(normalizedQuery);
                      });
                      
                      // Separate items into not purchased, unavailable, and purchased
                      const notPurchasedItems = filteredItems.filter(item => !item.purchased && !item.unavailable);
                      const unavailableItems = filteredItems.filter(item => item.unavailable && !item.purchased);
                      const purchasedItems = filteredItems.filter(item => item.purchased);
                      
                      // Sort function for items by name (Hebrew alphabetical)
                      const sortByName = (a: GroceryItem, b: GroceryItem) => {
                        return a.name.localeCompare(b.name, 'he');
                      };
                      
                      const renderRow = (item: GroceryItem, variant: 'active' | 'purchased' | 'unavailable') => (
                        <GroceryItemRow key={item.id} item={item} variant={variant} onTogglePurchased={handleTogglePurchased} onToggleUnavailable={handleToggleUnavailable} onQuantityChange={handleQuantityChange} onDelete={handleDeleteItem} onUpdateImage={handleUpdateItemImage} onAddPrice={variant === 'active' ? handleOpenAddPrice : undefined} onCategoryChange={handleCategoryChange} avgFallbackPrice={listAvgPrices.get(item.name) ?? null} updatingItemId={updatingItemId} deletingItemId={deletingItemId} uploadingImageForItem={uploadingImageForItem} selectionModeActive={selectionModeActive} selectedItemIds={selectedItemIds} toggleItemSelection={toggleItemSelection} bulkDeleting={bulkDeleting} />
                      );

                      // Category mode: collapsible groups in store-walk order. Collapse
                      // keys are namespaced per section so "collected" groups fold independently.
                      const renderItems = (
                        list: GroceryItem[],
                        variant: 'active' | 'purchased' | 'unavailable',
                        tone: 'primary' | 'muted'
                      ) => sortMode === 'category' ? (
                        groupItemsByCategory(list).map(([category, categoryItems]) => {
                          const key = `${variant}:${category}`;
                          return (
                            <CategoryGroup key={key} category={category} count={categoryItems.length} collapsed={collapsedCats.has(key)} onToggle={() => toggleCat(key)} tone={tone}>
                              <ul className="space-y-2 sm:space-y-3">{categoryItems.map((item) => renderRow(item, variant))}</ul>
                            </CategoryGroup>
                          );
                        })
                      ) : (
                        <ul className="space-y-2 sm:space-y-3">{[...list].sort(sortByName).map((item) => renderRow(item, variant))}</ul>
                      );

                      const activeGroupKeys = sortMode === 'category'
                        ? groupItemsByCategory(notPurchasedItems).map(([c]) => `active:${c}`)
                        : [];
                      const uncategorizedCount = notPurchasedItems.filter((i) => !i.category || i.category === 'ללא קטגוריה').length;
                      const allActiveCollapsed = activeGroupKeys.length > 0 && activeGroupKeys.every((k) => collapsedCats.has(k));

                      const predictedTotalRounded = cartEstimatedTotal;
                      const allPriced = cartPricedCount >= items.length;

                      return (
                        <div className="space-y-4 sm:space-y-6">
                          {/* Header */}
                          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 sm:p-6 shadow-sm [dir=rtl]:text-right">
                            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1 sm:mb-2">
                              🛒 רשימת הקניות שלי
                            </h1>
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                                {notPurchasedItems.length} פריטים חסרים{unavailableItems.length > 0 ? ` · ${unavailableItems.length} לא קיים` : ''} · {purchasedItems.length} נאספו
                              </div>
                              {predictedTotalRounded > 0 && (
                                <div className="text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-400">
                                  עלות משוערת: {allPriced ? '' : '~'}₪{predictedTotalRounded.toLocaleString()}
                                  {!allPriced && (
                                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                                      {' '}({cartPricedCount} מתוך {items.length} מתומחרים)
                                    </span>
                                  )}
                                  {usualSpend != null && (
                                    <span className="text-slate-500 dark:text-slate-400 font-normal"> · קנייה רגילה ~₪{usualSpend.toLocaleString()}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          
                          {/* Search and Sort Controls - Action Bar */}
                          <div className="sticky top-0 z-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 sm:p-4 shadow-sm [dir=rtl]:text-right">
                            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 [dir=rtl]:flex-row-reverse">
                              <Input
                                type="text"
                                placeholder="חפש פריט..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="flex-1"
                              />
                              <Select value={sortMode} onValueChange={(value: 'category' | 'alpha') => setSortMode(value)}>
                                <SelectTrigger className="w-full sm:w-[140px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="category">קטגוריה</SelectItem>
                                  <SelectItem value="alpha">א-ת</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            {filteredItems.length > 0 && (
                              <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 [dir=rtl]:flex-row-reverse">
                                <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600 dark:text-slate-400">
                                  <input
                                    type="checkbox"
                                    checked={filteredItems.length > 0 && filteredItems.every((i) => selectedItemIds.has(i.id))}
                                    onChange={() => {
                                      if (filteredItems.every((i) => selectedItemIds.has(i.id))) {
                                        clearSelection();
                                      } else {
                                        selectAllVisible(filteredItems.map((i) => i.id));
                                        setSelectionModeActive(true);
                                      }
                                    }}
                                    disabled={bulkDeleting}
                                    className="w-4 h-4 rounded border-slate-400 text-slate-600 focus:ring-slate-500"
                                  />
                                  {t.selectAll}
                                </label>
                                {selectedItemIds.size > 0 && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setShowBulkDeleteConfirm(true)}
                                      disabled={bulkDeleting}
                                      className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20 border-red-200 dark:border-red-800"
                                    >
                                      {bulkDeleting ? (
                                        <Loader2 className="h-4 w-4 animate-spin me-2" />
                                      ) : null}
                                      {t.deleteSelected(selectedItemIds.size)}
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={clearSelection}
                                      disabled={bulkDeleting}
                                      className="text-slate-600 dark:text-slate-400"
                                    >
                                      {t.clearSelection}
                                    </Button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                          
                          {/* Cheapest of the family's chains for this list */}
                          <CheapestStoreBanner
                            result={marketBanner}
                            listItemCount={notPurchasedItems.length + unavailableItems.length}
                            refreshing={priceRefreshing}
                            onRefresh={handleRefreshPrices}
                          />

                          {/* Empty States */}
                          {searchQuery.trim() && filteredItems.length === 0 && (
                            <Card className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                              <CardContent className="text-center py-8 [dir=rtl]:text-right">
                                <p className="text-slate-600 dark:text-slate-400 mb-4">
                                  לא נמצאו תוצאות עבור: <span className="font-semibold">&quot;{searchQuery}&quot;</span>
                                </p>
                                <Button
                                  onClick={() => setSearchQuery('')}
                                  variant="outline"
                                  className="border-slate-300 dark:border-slate-600"
                                >
                                  נקה חיפוש
                                </Button>
                              </CardContent>
                            </Card>
                          )}
                          
                          {!searchQuery.trim() && notPurchasedItems.length === 0 && unavailableItems.length === 0 && purchasedItems.length > 0 && (
                            <Card className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                              <CardContent className="text-center py-8 [dir=rtl]:text-right">
                                <p className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-2">
                                  כל הפריטים נאספו 🎉
                                </p>
                                <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                                  כל הפריטים ברשימה מסומנים כנאספו
                                </p>
                                <Button
                                  onClick={() => setPurchasedItemsExpanded(true)}
                                  variant="outline"
                                  className="border-slate-300 dark:border-slate-600"
                                >
                                  הצג פריטים שנאספו
                                </Button>
                              </CardContent>
                            </Card>
                          )}
                          
                          {/* Items not yet purchased */}
                          {notPurchasedItems.length > 0 && (
                            <div>
                              {(activeGroupKeys.length > 1 || uncategorizedCount > 0) && (
                                <div className="flex items-center justify-between gap-2 -mt-2 mb-1">
                                  {uncategorizedCount > 0 ? (
                                    <button
                                      type="button"
                                      onClick={handleAutoCategorize}
                                      disabled={categorizing}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 rounded-full px-3 py-1.5 min-h-[36px] disabled:opacity-60"
                                    >
                                      {categorizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span aria-hidden>✨</span>}
                                      סדר {uncategorizedCount} פריטים לקטגוריות
                                    </button>
                                  ) : <span />}
                                  {activeGroupKeys.length > 1 && (
                                    <CollapseAllButton allCollapsed={allActiveCollapsed} onClick={() => setAllCats(activeGroupKeys, !allActiveCollapsed)} />
                                  )}
                                </div>
                              )}
                              {renderItems(notPurchasedItems, 'active', 'primary')}
                            </div>
                          )}

                          {/* Purchased items section */}
                          {purchasedItems.length > 0 && (
                            <div>
                              <button
                                onClick={() => setPurchasedItemsExpanded(!purchasedItemsExpanded)}
                                className="w-full flex items-center justify-between p-3 mb-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-right [dir=rtl]:flex-row-reverse"
                              >
                                <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                                  ✔️ נאספו ({purchasedItems.length})
                                </h3>
                                <ChevronDown
                                  className={`h-4 w-4 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                                    purchasedItemsExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                              <div
                                className={`overflow-hidden transition-all duration-300 ${
                                  purchasedItemsExpanded ? 'max-h-[5000px] opacity-100' : 'max-h-0 opacity-0'
                                }`}
                              >
                                {renderItems(purchasedItems, 'purchased', 'muted')}
                            </div>
                          </div>
                        )}

                          {/* Unavailable items section */}
                          {unavailableItems.length > 0 && (
                            <div>
                              <button
                                onClick={() => setUnavailableItemsExpanded(!unavailableItemsExpanded)}
                                className="w-full flex items-center justify-between p-3 mb-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors text-right [dir=rtl]:flex-row-reverse"
                              >
                                <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                                  🚫 {t.unavailableInStore} ({unavailableItems.length})
                                </h3>
                                <ChevronDown
                                  className={`h-4 w-4 text-amber-500 dark:text-amber-400 transition-transform duration-200 ${
                                    unavailableItemsExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                              <div
                                className={`overflow-hidden transition-all duration-300 ${
                                  unavailableItemsExpanded ? 'max-h-[5000px] opacity-100' : 'max-h-0 opacity-0'
                                }`}
                              >
                                {renderItems(unavailableItems, 'unavailable', 'muted')}
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })()}
                  </CardContent>
                </Card>
                </div>
                </div>
              </div>
            </div>
            </>
          ) : activeUserId ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <Card className="shadow-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-w-md w-full">
                <CardContent className="py-12">
                  <div className="text-center text-slate-500 dark:text-slate-400">
                    <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-50 text-slate-400 dark:text-slate-500" />
                    <p className="font-medium mb-1 text-slate-600 dark:text-slate-300">{t.noListSelected}</p>
                    <p className="text-sm">{t.noListSelectedDescription}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}

          {/* Previous list / standalone purchase - Mobile: full-width drawer overlay */}
          <div className="md:hidden">
            <Drawer
              // Mobile only: a modal drawer blocks clicks on everything outside
              // it, and its portal escapes the md:hidden wrapper on desktop.
              open={isMobile && !!(viewingPreviousListId || viewingStandalonePurchaseId)}
              onOpenChange={(open) => {
                if (!open) handleClosePreviousList();
              }}
            >
              <DrawerContent
                side="right"
                className="w-[90vw] max-w-[420px] p-0 border-0 z-[100] overflow-y-auto"
              >
                <div className="p-4 pt-12">
                  {viewingPreviousListId ? previousListCardContent : standalonePurchaseCardContent}
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        </main>

        {/* Floating Action Button - Add item (Mobile only, build mode) */}
        {uiMode === 'build' && showFab && activeUserId && selectedListId && (
          <button
            onClick={() => handleOpenAddItemDialog()}
            className="fixed z-40 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center md:hidden right-6 [dir=rtl]:right-auto [dir=rtl]:left-6"
            style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
            aria-label="הוסף פריט"
          >
            <Plus className="h-6 w-6" />
          </button>
        )}

        {/* Mobile cart bottom bar (the dim overlay lives next to the cart sheet
            inside <main> so they share one stacking context — see content row) */}
        {uiMode === 'build' && activeUserId && selectedListId && !cartOpen && (
          <CartBar
            itemCount={items.length}
            estimatedTotal={cartEstimatedTotal}
            allPriced={cartPricedCount >= items.length}
            onOpen={() => setCartOpen(true)}
          />
        )}
      </div>

      {/* Complete List Confirmation Dialog */}
      <AlertDialog open={showCompleteDialog} onOpenChange={(open) => { if (!open) setCompleteListTotalCost(''); setShowCompleteDialog(open); }}>
        <AlertDialogContent className="[dir=rtl]:text-right">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.markListCompleted}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.confirmMarkCompleted}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <label htmlFor="complete-total-cost" className="text-sm text-slate-600 dark:text-slate-400 block mb-1 text-right">
              {t.totalCostOptional}
            </label>
            <Input
              id="complete-total-cost"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              placeholder="0"
              value={completeListTotalCost}
              onChange={(e) => setCompleteListTotalCost(e.target.value)}
              className="text-right"
            />
          </div>
          <AlertDialogFooter className="[dir=rtl]:flex-row-reverse">
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleMarkListCompleted}
              className="bg-green-600 hover:bg-green-700"
              disabled={completingListId !== null}
            >
              {t.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* Delete Previous List Confirmation Dialog */}
      <AlertDialog open={showDeletePreviousDialog} onOpenChange={setShowDeletePreviousDialog}>
        <AlertDialogContent className="[dir=rtl]:text-right">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deletePreviousList}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.confirmDeletePreviousList}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="[dir=rtl]:flex-row-reverse">
            <AlertDialogCancel onClick={() => setListToDelete(null)} disabled={deletingPreviousList}>{t.cancel}</AlertDialogCancel>
            <Button
              onClick={handleDeletePreviousList}
              disabled={deletingPreviousList}
              className="bg-red-600 hover:bg-red-700"
            >
              {deletingPreviousList ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin me-2" />
                  {t.delete}
                </>
              ) : (
                t.delete
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Standalone Purchase Confirmation Dialog */}
      <AlertDialog open={showDeletePurchaseDialog} onOpenChange={setShowDeletePurchaseDialog}>
        <AlertDialogContent className="[dir=rtl]:text-right">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteStandalonePurchase}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.confirmDeleteStandalonePurchase}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="[dir=rtl]:flex-row-reverse">
            <AlertDialogCancel onClick={() => setPurchaseToDelete(null)} disabled={deletingStandalonePurchase}>{t.cancel}</AlertDialogCancel>
            <Button
              onClick={handleDeleteStandalonePurchase}
              disabled={deletingStandalonePurchase}
              className="bg-red-600 hover:bg-red-700"
            >
              {deletingStandalonePurchase ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin me-2" />
                  {t.delete}
                </>
              ) : (
                t.delete
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Selected Items Confirmation Dialog */}
      <AlertDialog open={showBulkDeleteConfirm} onOpenChange={(open) => { setShowBulkDeleteConfirm(open); if (!open && uiMode === 'shop' && !bulkDeleting) clearSelection(); }}>
        <AlertDialogContent className="[dir=rtl]:text-right">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.delete}</AlertDialogTitle>
            <AlertDialogDescription>
              {items.length > 0 && selectedItemIds.size === items.length
                ? t.confirmDeleteAll(items.length)
                : t.confirmDeleteSelected(selectedItemIds.size)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="[dir=rtl]:flex-row-reverse">
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              className="bg-red-600 hover:bg-red-700"
              disabled={bulkDeleting}
            >
              {bulkDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin me-2" />
                  {t.delete}
                </>
              ) : (
                t.delete
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Shopping Assistant Floating Button - Bottom left (LTR) / right (RTL); one menu stays in top bar only */}
      {activeUserId && selectedListId && (
        <Button
          onClick={() => setShowAssistant(!showAssistant)}
          className={`fixed w-14 h-14 rounded-full shadow-2xl text-white border-0 z-50 left-6 [dir=rtl]:left-auto [dir=rtl]:right-6 transition-all duration-200 ${
            showAssistant 
              ? 'bg-gradient-to-br from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 scale-110' 
              : 'bg-gradient-to-br from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 hover:scale-110'
          }`}
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
          size="lg"
          title={showAssistant ? "סגור עוזר קניות" : "פתח עוזר קניות"}
        >
          <Bot className="h-6 w-6" />
        </Button>
      )}

      {/* Add Price Dialog */}
      <AlertDialog open={!!priceDialogItem} onOpenChange={(open) => { if (!open) { setPriceDialogItem(null); setPriceDialogValue(''); } }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>הוסף מחיר ליחידה</AlertDialogTitle>
            <AlertDialogDescription>
              {priceDialogItem?.name} — הזן מחיר ליחידה (₪) כדי לשפר את ההצעות העתידיות.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={priceDialogValue}
              onChange={(e) => setPriceDialogValue(e.target.value)}
              placeholder="0.00"
              className="text-right"
              dir="ltr"
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') handleSavePriceDialog(); }}
            />
          </div>
          <AlertDialogFooter className="flex-row-reverse gap-2">
            <AlertDialogAction onClick={handleSavePriceDialog}>שמור</AlertDialogAction>
            <AlertDialogCancel>ביטול</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ReadyCheckDialog
        open={showReadyCheck}
        forgotten={showReadyCheck ? likelyForgotten() : []}
        cheapest={cheapestChain}
        estimatedTotal={cartEstimatedTotal}
        usualSpend={usualSpend}
        onCancel={() => setShowReadyCheck(false)}
        onConfirm={async (add) => {
          for (const s of add) await handleAddFromCatalog(suggestionToEntry(s), s.typicalQty);
          setShowReadyCheck(false);
          await handleMarkReady();
        }}
      />

      {/* Import Receipt Panel */}
      {showImportReceipt && activeUserId && (
        <ImportReceiptPanel
          userId={activeUserId}
          preselectedListId={importUnlinked ? null : viewingPreviousListId}
          activeListId={importUnlinked ? null : selectedListId}
          completedLists={completedListsForDropdown}
          initialFiles={sharedReceipt?.files}
          initialLink={sharedReceipt?.link}
          onClose={() => { setShowImportReceipt(false); setSharedReceipt(null); setImportUnlinked(false); }}
          onRecordSaved={async () => {
            if (!activeUserId) return;
            try {
              if (viewingPreviousListId) {
                const records = await fetchPurchaseRecordsByListId(viewingPreviousListId, activeUserId);
                setPreviousListPurchases(records);
              }
              const standalone = await fetchStandalonePurchaseRecords(activeUserId);
              setStandalonePurchases(standalone);
              // Receipt items may introduce new catalog entries/prices, and
              // may have marked items on the current list as bought.
              setCatalogRefreshTrigger((prev) => prev + 1);
              if (selectedListId) setItems(await fetchGroceryItems(selectedListId, activeUserId));
            } catch {
              // Failed to reload
            }
          }}
        />
      )}

      {/* Item Match Settings - now a dedicated page at /settings */}

      {/* Shopping Assistant */}
      {showAssistant && (
        <AssistantPanel
          userId={activeUserId}
          selectedListId={selectedListId}
          currentListItems={items}
          onClose={() => setShowAssistant(false)}
          onItemsAdded={async () => {
            // Reload items when assistant adds items
            if (selectedListId && activeUserId) {
              try {
                const loadedItems = await fetchGroceryItems(selectedListId, activeUserId);
                setItems(loadedItems);
              } catch {
                // Failed to reload items - error already handled
              }
            }
          }}
          priorListId={viewingPreviousListId}
          priorListTotalCost={previousListMeta?.total_cost ?? null}
          onPriorListCostUpdated={async () => {
            if (viewingPreviousListId && activeUserId) {
              try {
                const meta = await getGroceryListById(viewingPreviousListId, activeUserId);
                setPreviousListMeta(meta);
              } catch {
                // Failed to refetch - keep current state
              }
            }
          }}
        />
      )}
    </div>
  );
}
