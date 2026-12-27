/**
 * iScreen 苹果收据校验 Mock（仅处理 verifyReceipt）
 * 适用：Loon 响应脚本（http-response）
 *
 * 用途：如果 App 仍在客户端直连 Apple 的 verifyReceipt 校验订阅收据，
 *       这里直接返回“订阅有效”的伪造响应，用来实测“收据校验”这条假设。
 * 若抓包中从未出现 buy/sandbox.itunes.apple.com 的 verifyReceipt 请求，
 *       说明会员判定在 StoreKit 本地权益，本脚本不会生效，也无需保留。
 */
(function () {
  "use strict";

  var EXPIRES_MS = "2013017600000"; // 2033-10-09，远大于当前时间

  function buildJson() {
    var now = String(Date.now());
    var productId = "iscreen.vip"; // 多数 App 只校验有效期，不比对具体商品 ID

    var item = {
      quantity: "1",
      product_id: productId,
      transaction_id: "2000000000000001",
      original_transaction_id: "2000000000000001",
      purchase_date_ms: now,
      original_purchase_date_ms: now,
      purchase_date: "2026-12-26 00:00:00 Etc/GMT",
      expires_date: "2033-10-09 00:00:00 Etc/GMT",
      expires_date_ms: EXPIRES_MS,
      is_trial_period: "false",
      is_in_intro_offer_period: "false"
    };

    var receipt = {
      receipt_type: "Production",
      app_item_id: "1534704608",
      in_app: [item]
    };

    var resp = {
      status: 0,
      environment: "Production",
      receipt: receipt,
      latest_receipt_info: [item],
      latest_receipt: "iScreenMockReceipt",
      pending_renewal_info: [
        {
          auto_renew_product_id: productId,
          auto_renew_status: "0",
          expiration_intent: "1"
        }
      ],
      "is-retryable": false
    };

    return JSON.stringify(resp);
  }

  $done({
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: buildJson()
  });
})();
