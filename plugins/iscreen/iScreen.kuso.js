/**
 * iScreen 全站 kuso.xyz 响应改写（v6）
 * 适用：Loon 响应脚本（http-response）
 *
 * 日志显示 /configs2/default 的响应结构与 /configs 不同：v5 判断 config=false、marked=0，
 * 说明之前的配置改写没有落到这个接口上。v6 因此改为：
 *   1) 配置改写不再依赖固定路径：data 是对象/数组、甚至配置直接在根节点，都会套用；
 *   2) 弹窗开关按字段名在整棵 JSON 树上递归关闭（不管嵌套多深）；
 *   3) 日志打印根节点/二级结构以及被命中的弹窗字段名，便于继续定位。
 */
(function () {
  "use strict";

  var VIP_EXPIRE = 2013017600; // 2033-10-09，远大于当前时间
  var VIP_TYPE = 3; // v8 对照实验：抬高会员档位（原值 1），验证是否还有按档位限定的功能
  var marked = 0;
  var isConfig = false;
  var popupHits = [];

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isPopupKey(key) {
    if (key === "vipPopupType") return false; // 这个字段的语义是“弹窗样式”，保留 3
    return /(popup|pop_up|poplist|pop_list|popwin|pop_win|paywall|pay_?view|vip_?view|buy_?view|purchase|subscri|iap_|_iap|alert|guide|prompt)/i.test(key) ||
      /vip.*(show|open|window|view|banner|guide|tip|float)/i.test(key);
  }

  // 对一个对象里的弹窗字段做关闭；返回命中的字段名
  function closePopupKeys(obj) {
    var hits = [];
    for (var key in obj) {
      if (!has(obj, key)) continue;
      if (!isPopupKey(key)) continue;
      var val = obj[key];
      if (typeof val === "boolean") {
        obj[key] = false;
        hits.push(key + "=false");
      } else if (typeof val === "number") {
        if (/interval|time|delay|cooldown|period|rate/i.test(key)) {
          obj[key] = 999999999;
          hits.push(key + "=999999999");
        } else if (/type|style|version/i.test(key)) {
          // 保留原值
        } else {
          obj[key] = 0;
          hits.push(key + "=0");
        }
      } else if (Array.isArray(val) && /(popup|pop_up|poplist|pop_list|popwin|pop_win|paywall|pay_?view|vip_?view|buy_?view)/i.test(key)) {
        obj[key] = [];
        hits.push(key + "=[]");
      }
    }
    return hits;
  }

  // 广告开关：ad_group_configs 里每个广告位的 rate / adEnabled 归零
  function killAds(node, depth) {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) killAds(node[i], depth + 1);
      return;
    }
    if (has(node, "code") && (has(node, "rate") || has(node, "adEnabled"))) {
      if (typeof node.rate === "number") node.rate = 0;
      if (typeof node.adEnabled === "number") node.adEnabled = 0;
      if (typeof node.rate === "string" && /^\d+$/.test(node.rate)) node.rate = "0";
    }
    for (var key in node) {
      if (has(node, key) && node[key] && typeof node[key] === "object") killAds(node[key], depth + 1);
    }
  }

  // 配置接口的会员/广告/弹窗开关（不依赖具体路径）
  function applyConfig(data) {
    isConfig = true;

    // 去广告
    data.FeedBanner = "3333";
    data.IsandBannerAd = 0;
    data.noAds = 1;
    data.main_pop_ad_interval = 0;
    data.launchAd = 0;
    data.FeedAd = 0;
    data.BannerAd = 0;
    data.rewardAd = 0;
    data.ThemeFeedAd = 4;
    data.showOurApp = 1;
    data.review_pop_interval = 300;
    data.SplashInter = 300;
    data.indexAdShowRate = 0;
    data.WidgetviewAD = 0;

    // 会员与弹窗
    data.vipPopupType = 3;
    data.ai_painting = 1;
    data.ai_painting_wp = 1;
    data.lockscreen_noVip = "0,1";
    data.pic_lock_count = 50;
    data.Hudong_Interval = 900;
    data.showRing = 1;
    data.activityUpdateTime = 1687959242;
    data.lang = "zh";
    data.country = "cn";
    data.iapVipPopupEnable = 0;
    data.iapVipPopupInterval = 999999999;
    data.iapRetainPopupInterval = 999999999;
    data.ShowVipClaimViewInterval = 999999999;
    data.iapPageOpenCountLimit = 0;
    data.bottomFloatingIAP = 0;

    closePopupKeys(data);
  }

  function isConfigLike(data) {
    return !!data && typeof data === "object" && !Array.isArray(data) && (
      has(data, "noAds") ||
      has(data, "vipPopupType") ||
      has(data, "iapVipPopupEnable") ||
      has(data, "ai_painting")
    );
  }

  // 递归关闭整棵 JSON 上所有弹窗类字段（不管嵌套在哪一层）
  function suppressPopups(node, depth) {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) suppressPopups(node[i], depth + 1);
      return;
    }
    popupHits = popupHits.concat(closePopupKeys(node));
    for (var key in node) {
      if (has(node, key) && node[key] && typeof node[key] === "object") {
        suppressPopups(node[key], depth + 1);
      }
    }
  }

  // 递归遍历整棵 JSON：凡是带会员字段的对象，一律改成已开通
  function mark(node) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) mark(node[i]);
      return;
    }

    var vipKeys = ["vip", "vip_type", "vip_expire", "is_vip", "isVip", "isVIP", "svip", "vip_level", "vip_level_type"];
    var hit = false;
    for (var k = 0; k < vipKeys.length; k++) {
      if (has(node, vipKeys[k])) { hit = true; break; }
    }

    if (hit) {
      if (has(node, "vip")) node.vip = 1;
      if (has(node, "vip_type")) {
        node.vip_type = VIP_TYPE;
      }
      if (has(node, "vip_expire")) node.vip_expire = VIP_EXPIRE;
      if (has(node, "is_vip")) {
        node.is_vip = typeof node.is_vip === "boolean" ? true : 1;
      }
      if (has(node, "isVip")) {
        node.isVip = typeof node.isVip === "boolean" ? true : 1;
      }
      if (has(node, "isVIP")) {
        node.isVIP = typeof node.isVIP === "boolean" ? true : 1;
      }
      if (has(node, "svip")) {
        node.svip = typeof node.svip === "boolean" ? true : 1;
      }
      if (has(node, "vip_level")) {
        node.vip_level = 3;
      }
      if (has(node, "vip_level_type")) {
        node.vip_level_type = 3;
      }
      if (has(node, "open_diy_theme")) node.open_diy_theme = 1;
      marked++;
    }

    for (var key in node) {
      if (has(node, key) && node[key] && typeof node[key] === "object") {
        mark(node[key]);
      }
    }
  }

  var raw = $response && $response.body;
  if (!raw || typeof raw !== "string") {
    $done({});
    return;
  }

  var json;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    $done({});
    return;
  }

  if (!json || typeof json !== "object") {
    $done({});
    return;
  }

  // 配置改写：根节点本身就是配置 / data 是配置对象 / data 是配置对象数组
  if (isConfigLike(json)) applyConfig(json);

  var data = json.data;
  if (isConfigLike(data)) {
    applyConfig(data);
  } else if (Array.isArray(data)) {
    for (var i = 0; i < data.length; i++) {
      if (isConfigLike(data[i])) applyConfig(data[i]);
    }
  } else if (data && typeof data === "object") {
    // 有些版本把配置放在 data 下的子对象里（如 data.config / data.settings）
    for (var dk in data) {
      if (has(data, dk) && isConfigLike(data[dk])) applyConfig(data[dk]);
    }
  }

  // 整棵树递归兜底：关闭所有弹窗类字段 + 关闭广告位 + 打开会员字段
  suppressPopups(json, 0);
  killAds(json, 0);
  mark(json);

  var url = ($request && $request.url) || "";
  console.log(
    "iScreen.kuso v8: url=" + url +
    " config=" + isConfig +
    " marked=" + marked +
    " popup=[" + popupHits.join(",") + "]" +
    " root=[" + Object.keys(json).join(",") + "]" +
    " dataType=" + (Array.isArray(data) ? "array" : typeof data) +
    " dataKeys=[" + (data && typeof data === "object" ? Object.keys(data).join(",") : "") + "]"
  );

  $done({ body: JSON.stringify(json) });
})();
