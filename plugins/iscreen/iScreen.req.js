/**
 * iScreen 请求参数改写（v8 对照实验）
 * 适用：Loon 请求脚本（http-request）
 *
 * 抓包里每个 kuso.xyz 请求都带客户端本地的 vip=0（来自 StoreKit 权益）。
 * 这里把 URL 查询串里的 vip=0 改成 vip=1，请求体 JSON 里如有 "vip":0/false 也改成 1/true，
 * 用来验证服务端是否按这个参数决定下发内容或放行会员功能。
 */
(function () {
  "use strict";

  var req = $request || {};
  var out = {};
  var changedUrl = false;
  var changedBody = false;

  if (typeof req.url === "string") {
    var newUrl = req.url.replace(/([?&])vip=0(&|$)/i, "$1vip=1$2");
    if (newUrl !== req.url) changedUrl = true;
    out.url = newUrl;
  }

  if (typeof req.body === "string" && req.body.length > 0) {
    var newBody = req.body
      .replace(/("vip"\s*:\s*)0(\s*[,}\]])/g, "$11$2")
      .replace(/("vip"\s*:\s*)false(\s*[,}\]])/gi, "$1true$2");
    if (newBody !== req.body) {
      changedBody = true;
      out.body = newBody;
    }
  }

  console.log("iScreen.req: urlChanged=" + changedUrl + " bodyChanged=" + changedBody + " url=" + (out.url || ""));
  $done(out);
})();
