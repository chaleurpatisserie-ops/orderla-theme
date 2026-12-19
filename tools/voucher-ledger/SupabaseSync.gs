/**
 * Voucher Ledger -> Supabase order sync (ad tracking).
 * Paste into the CA Voucher Ledger's Apps Script (Extensions > Apps Script) as a new file.
 * Project Settings > Script properties: add SB_ORDERS_KEY (the orders-sync key, kept out of git).
 * Run installSupabaseSync() once and approve. After that it runs on Google's servers
 * every 15 minutes: no PC needs to be on.
 *
 * Sends the newest rows of the Orders tab (phone, date, form, status, order_code, source)
 * to the Supabase function `orders-sync`, which inserts new orders and updates statuses.
 * Re-sending a row is safe (matched by order_code).
 */
var SB_ORDERS_URL = 'https://wahzoiquxrczrreazvux.supabase.co/functions/v1/orders-sync';
var SB_ROWS = 400;

function pushOrdersToSupabase() {
  var key = PropertiesService.getScriptProperties().getProperty('SB_ORDERS_KEY');
  var sh = SpreadsheetApp.getActive().getSheetByName('Orders');
  if (!key || !sh) return;
  var last = sh.getLastRow(), cols = sh.getLastColumn();
  if (last < 2) return;
  var hdr = sh.getRange(1, 1, 1, cols).getDisplayValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (n) { return hdr.indexOf(n); };
  // Newest rows may be at the top (backfill) or the bottom (webhook): send both ends.
  var n = Math.min(SB_ROWS, last - 1);
  var top = sh.getRange(2, 1, n, cols).getDisplayValues();
  var bottom = last - 1 > n ? sh.getRange(last - n + 1, 1, n, cols).getDisplayValues() : [];
  var rows = top.concat(bottom).map(function (r) {
    return {
      phone: r[col('phone')], date: r[col('date')], store: r[col('form')], status: r[col('status')],
      order_code: r[col('order_code')], source: r[col('source')],
      total: col('total') >= 0 ? r[col('total')] : '', tag: col('tag') >= 0 ? r[col('tag')] : ''
    };
  }).filter(function (o) { return o.order_code; });
  var res = UrlFetchApp.fetch(SB_ORDERS_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-ca-key': key }, payload: JSON.stringify({ rows: rows })
  });
  if (res.getResponseCode() !== 200) console.warn('orders-sync ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
}

function installSupabaseSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pushOrdersToSupabase') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('pushOrdersToSupabase').timeBased().everyMinutes(15).create();
  pushOrdersToSupabase();
}
