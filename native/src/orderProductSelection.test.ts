import { expect, it } from 'vitest';
import { angiopharmOrderError, angiopharmOrderRoute, selectionOrderId, PRODUCT_REQUEST_STATUSES, isOrderSelectionStore } from './orderProductSelection';
it('carries the exact existing order into chat collection mode',()=>{const u=new URL(angiopharmOrderRoute(42),'https://shop.test');expect(u.pathname).toBe('/order-add');expect(Object.fromEntries(u.searchParams)).toEqual({order:'42',mode:'chat',collection:'angiopharm'});});
it.each([undefined,'','0','-1','NaN','42&order=99',['42','99'],'9007199254740992'])('rejects invalid or ambiguous order %s',raw=>expect(selectionOrderId(raw)).toBeNull());
it('accepts a valid order and guards an invalid route ID',()=>{expect(selectionOrderId('42')).toBe(42);expect(()=>angiopharmOrderRoute(NaN)).toThrow();});
it.each(PRODUCT_REQUEST_STATUSES)('allows additions in %s with personal access',status=>expect(angiopharmOrderError({angiopharmAccess:true,status})).toBeNull());
it.each(['payment','exported','cancelled','no_contact'])('keeps closed or paused order %s out of the picker',status=>expect(angiopharmOrderError({angiopharmAccess:true,status})).toMatch(/закрыт/));
it('requires current personal permission',()=>expect(angiopharmOrderError({angiopharmAccess:false,status:'assembly'})).toMatch(/менеджер/));

it('keeps barcode scanning inside the order picker',()=>{expect(isOrderSelectionStore('angiopharm')).toBe(true);expect(isOrderSelectionStore('pick')).toBe(true);expect(isOrderSelectionStore('main')).toBe(false);expect(isOrderSelectionStore(undefined)).toBe(false);});
