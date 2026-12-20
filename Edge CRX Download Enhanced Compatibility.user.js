// ==UserScript==
// @name         EdgeCRX下载 增强兼容版
// @namespace    https://scriptcat.org/zh-CN/users/224033
// @version      2.0.0
// @description  请看脚本内有详细介绍。Edge 官方商店扩展一键下载，支持 CRX 原始签名包 / 去签名 ZIP 双格式；兼容油猴、脚本猫、暴力猴，桌面与安卓移动端均可使用。
// @match        https://microsoftedge.microsoft.com/addons/detail/*
// @connect      edge.microsoft.com
// @grant        GM_download
// @grant        GM_registerMenuCommand
// @license      AGPL-3.0
// @original-author 145a
// @original-license AGPL-3.0
// @original-script https://scriptcat.org/scripts/code/7292
// @author       original:145a，enhanced by modify
// @homepageURL  https://scriptcat.org/zh-CN/users/224033
// @homepageURL  https://greasyfork.org/zh-CN/users/1673002-%E6%B5%AA%E8%BF%9B
// ==/UserScript==

(function() {
    'use strict';

    // 提取扩展ID
    function getExtensionId() {
        const m = window.location.pathname.match(/\/detail\/([^/?#]+)/);
        return m ? m[1] : null;
    }

    // 获取页面上的扩展显示名称
    function getExtensionName(){
        let titleEl = document.querySelector("h1");
        if(!titleEl) return getExtensionId();
        return titleEl.textContent.trim().replace(/[\\/:*?"<>|]/g,"_");
    }

    // 构造Edge官方crx直链
    function buildCrxUrl(extId){
        return `https://edge.microsoft.com/extensionwebstorebase/v1/crx?x=${extId}`;
    }

    // 弹窗提示
    function toast(msg, duration=2500){
        let div = document.createElement("div");
        div.style.cssText = `
            position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:999999;
            background:#222;color:#fff;padding:10px 16px;border-radius:6px;font-size:14px;
        `;
        div.innerText = msg;
        document.body.appendChild(div);
        setTimeout(()=>div.remove(), duration);
    }

    // -------------------- 下载CRX（原生GM_download，优先，性能好） --------------------
    function downloadCrx(){
        const extId = getExtensionId();
        if(!extId){
            toast("❌ 无法识别当前页面扩展ID，请确认在Edge商店详情页");
            return;
        }
        const name = getExtensionName();
        const url = buildCrxUrl(extId);
        try {
            if(typeof GM_download === "function"){
                GM_download({
                    url:url,
                    filename:`${name}.crx`,
                    onload:()=>toast("✅ CRX下载已触发（原始签名包）"),
                    onerror:(err)=>{
                        toast(`⚠️ GM_download失败：${err?.error||"未知"}，复制链接手动下载`);
                        navigator.clipboard?.writeText(url).catch(()=>{});
                    }
                });
            }else{
                // 降级：打开新标签页，浏览器接管下载
                window.open(url,"_blank");
                toast("ℹ️ 当前脚本管理器不支持GM_download，新标签打开下载链接");
            }
        }catch(e){
            toast(`异常：${e.message}`);
        }
    }

    // -------------------- 【备选模式】下载剥离头部的ZIP（类似脚本B效果） --------------------
    async function downloadAsPureZip(){
        const extId = getExtensionId();
        if(!extId){
            toast("❌ 无法识别扩展ID");
            return;
        }
        const name = getExtensionName();
        const url = buildCrxUrl(extId);
        try{
            const resp = await fetch(url);
            if(!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const buf = await resp.arrayBuffer();
            const arr = new Uint8Array(buf);
            // CRX头部魔数：Crx2 / Crx3，跳过签名头部，定位zip起始
            let offset=0;
            if(arr[0]===67&&arr[1]===114&&arr[2]===120){ // Crx魔数 "Crx"
                offset = 16 + new DataView(arr.buffer).getUint32(8,true);
            }
            const zipBin = arr.slice(offset);
            const blob = new Blob([zipBin],{type:"application/zip"});
            const objUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = objUrl;
            a.download = `${name}.zip`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(objUrl);
            toast("✅ 已输出无签名zip包（可直接解压加载已解压扩展）");
        }catch(err){
            toast(`ZIP模式失败：${err.message}，请改用CRX模式`);
        }
    }

    // -------------------- 页面注入可视化按钮（桌面+移动端可见） --------------------
    function injectUiButton(){
        if(document.getElementById("_crx_download_ui")) return;
        const wrap = document.createElement("div");
        wrap.id="_crx_download_ui";
        wrap.style.cssText = `
            position:fixed;bottom:16px;right:16px;z-index:99999;display:flex;gap:8px;
            flex-wrap:wrap;max-width:calc(100vw - 32px);
        `;
        const btnCrx = document.createElement("button");
        btnCrx.textContent="下载CRX(原始)";
        btnCrx.style.cssText="padding:8px 12px;background:#0078d4;color:white;border:none;border-radius:6px;";
        btnCrx.onclick=downloadCrx;

        const btnZip = document.createElement("button");
        btnZip.textContent="下载ZIP(去签名)";
        btnZip.style.cssText="padding:8px 12px;background:#2ecc71;color:white;border:none;border-radius:6px;";
        btnZip.onclick=downloadAsPureZip;

        wrap.appendChild(btnCrx);
        wrap.appendChild(btnZip);
        document.body.appendChild(wrap);
    }

    // 注册脚本菜单命令（脚本猫/油猴菜单）
    if(typeof GM_registerMenuCommand === "function"){
        GM_registerMenuCommand("Edge‑CRX‑Downloader：下载原始CRX", downloadCrx);
        GM_registerMenuCommand("Edge‑CRX‑Downloader：直接下载ZIP(去签名)", downloadAsPureZip);
    }

    // DOM就绪后注入UI
    function waitDomReady(){
        if(document.body){
            injectUiButton();
        }else{
            requestAnimationFrame(waitDomReady);
        }
    }
    if(document.readyState==="loading"){
        document.addEventListener("DOMContentLoaded",injectUiButton);
    }else{
        waitDomReady();
    }

})();
